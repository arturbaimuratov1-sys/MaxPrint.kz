import sharp from "sharp";
import { writeFileSync } from "node:fs";
for (let i = 0; i < 3; ++i)
  await sharp("art/products.png")
    .extract({ left: i * 724 + 3, top: 3, width: 718, height: 718 })
    .webp({ quality: 90 })
    .toFile("public/product" + i + ".webp");
let src = "# MaxPrint die cuts, each contour normalized to 1 m width\n";
function simplify(points) {
  let a = points[0],
    b = points.at(-1),
    best = 1.65,
    at = -1;
  let x = b[0] - a[0],
    y = b[1] - a[1];
  points.forEach(([u, v], i) => {
    let t = Math.min(
      1,
      Math.max(0, ((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y || 1)),
    );
    let d = Math.hypot(u - a[0] - x * t, v - a[1] - y * t);
    if (d > best) {
      best = d;
      at = i;
    }
  });
  return at < 0
    ? [a, b]
    : simplify(points.slice(0, at + 1))
        .slice(0, -1)
        .concat(simplify(points.slice(at)));
}
for (const [name, left, top, width, height] of [
  ["tiger", 0, 0, 680, 660],
  ["smile", 680, 0, 574, 632],
  ["orbit", 0, 680, 730, 574],
  ["bolt", 750, 632, 504, 622],
  ["brand", 0, 0, 1000, 300],
]) {
  const img =
    name == "brand"
      ? sharp(
          Buffer.from(
            `<svg width="1000" height="300" xmlns="http://www.w3.org/2000/svg"><g transform="skewX(-12)" font-family="Arial Black" font-size="188" font-weight="900" letter-spacing="-12"><rect x="72" y="36" rx="52" width="890" height="228" fill="white"/><text transform="scale(.74 1)" x="135" y="216" textLength="846" lengthAdjust="spacingAndGlyphs" fill="#ed0011" stroke="#ed0011" stroke-width="6">MAX<tspan fill="#0b0b0b" stroke="#0b0b0b">PRINT</tspan></text></g></svg>`,
          ),
        )
      : sharp("art/decals.png").extract({ left, top, width, height });
  const data = await img.ensureAlpha().raw().toBuffer();
  const inside = (x, y) =>
    x >= 0 &&
    y >= 0 &&
    x < width &&
    y < height &&
    data[(x + y * width) * 4 + 3] > 150;
  const edges = new Map(),
    stride = width + 1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (inside(x, y)) {
        let k = y * stride + x;
        if (!inside(x, y - 1)) edges.set(k, k + 1);
        if (!inside(x + 1, y)) edges.set(k + 1, k + 1 + stride);
        if (!inside(x, y + 1)) edges.set(k + 1 + stride, k + stride);
        if (!inside(x - 1, y)) edges.set(k + stride, k);
      }
  let loop = [];
  while (edges.size) {
    let k = edges.keys().next().value,
      points = [];
    while (edges.has(k)) {
      points.push([k % stride, Math.floor(k / stride)]);
      let j = edges.get(k);
      edges.delete(k);
      k = j;
    }
    if (points.length > loop.length) loop = points;
  }
  const bounds = [0, 1].map((i) => [
    Math.min(...loop.map((p) => p[i])),
    Math.max(...loop.map((p) => p[i])),
  ]);
  const [[l, r], [t, b]] = bounds,
    w = r - l,
    h = b - t;
  const pts = simplify([...loop, loop[0]])
    .slice(0, -1)
    .reverse()
    .map(
      ([x, y]) =>
        "(" +
        ((x - l) / w - 0.5).toFixed(5) +
        "," +
        ((h * 0.5 - y + t) / w).toFixed(5) +
        ")",
    );
  console.log(name, bounds, pts.length);
  src +=
    name +
    " = extrude2d([" +
    pts.join(",") +
    '], -0.010, 0) | mat("vinyl",color=(1,1,1),roughness=0.28) | move(' +
    ["tiger", "smile", "orbit", "bolt", "brand"].indexOf(name) * 1.15 +
    ",0,0)\n";
  let tex = sharp(data, { raw: { width, height, channels: 4 } }).extract({
    left: l,
    top: t,
    width: w,
    height: h,
  });
  await tex
    .clone()
    .flatten({ background: "#ffffff" })
    .webp({ quality: 95 })
    .toFile("public/" + name + ".webp");
  let pad = Math.round(0.18 * w);
  await tex
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: "#00000000",
    })
    .extractChannel(3)
    .blur(0.042 * w)
    .resize(320)
    .webp()
    .toFile("public/" + name + "-shade.webp");
}
writeFileSync("art/pack.sculta", src);
