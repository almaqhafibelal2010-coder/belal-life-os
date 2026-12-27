/**
 * Project Infinity Phase 16 — builds assets/models/body.bin.
 *
 *   node scripts/build-body-model.mjs
 *
 * The body is original work: it is sculpted here from ellipsoids and tapered
 * capsules, so no third-party model or licence is involved. It is a stylised
 * training figure without a face, not a medical illustration.
 *
 * Steps: signed distance field -> surface nets mesh -> snap to the surface ->
 * cut at x = 0 (the viewer mirrors the half) -> split triangles along muscle
 * borders -> normals, soft shadows, border lines -> compact binary file.
 *
 * Units are metres, y points up, z points to the front. Only x >= 0 is modelled.
 * The app never runs this script. Run it again only after changing the shape.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MUSCLE_IDS } from '../src/data/exercise-catalog.js';

const GRID = .0115;
export const REGIONS = ['body', ...MUSCLE_IDS];

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const smoothMin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

/** Ellipsoid with radii along its own axes; `axis` is the direction of the y radius. */
function ellipsoid(center, radii, axis = [0, 1, 0]) {
  const y = norm(axis), x = norm(cross(y, [0, 0, 1])), z = cross(x, y);
  return p => {
    const q = sub(p, center), l = [dot(q, x) / radii[0], dot(q, y) / radii[1], dot(q, z) / radii[2]];
    const k0 = Math.hypot(...l), k1 = Math.hypot(l[0] / radii[0], l[1] / radii[1], l[2] / radii[2]);
    return k1 < 1e-9 ? -Math.min(...radii) : k0 * (k0 - 1) / k1;
  };
}
/** Muscle belly between two points: thick in the middle, thin at the tendons. */
const belly = (a, b, width, depth = width, stretch = 1.12) => ellipsoid([(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2], [width, Math.hypot(...sub(b, a)) / 2 * stretch, depth], sub(b, a));
/** Capsule with two radii. */
function limb(a, b, ra, rb) {
  const ab = sub(b, a), length = dot(ab, ab);
  return p => { const ap = sub(p, a), t = Math.min(1, Math.max(0, dot(ap, ab) / length)); return Math.hypot(ap[0]-ab[0]*t, ap[1]-ab[1]*t, ap[2]-ab[2]*t) - (ra + (rb - ra) * t); };
}

/** [blend, shapes]: how softly the parts of one group run into each other. */
const BODY = [
  [.022, [ // head and neck
    ellipsoid([0, 1.692, .006], [.075, .096, .093]), ellipsoid([0, 1.622, .034], [.052, .054, .058]), limb([0, 1.62, -.014], [0, 1.45, -.022], .051, .064),
  ]],
  [.04, [ // trunk
    ellipsoid([0, 1.312, -.004], [.150, .190, .101]), ellipsoid([0, 1.12, .001], [.128, .17, .085]), ellipsoid([0, .958, -.002], [.148, .098, .095]),
    limb([0, 1.44, -.016], [.160, 1.437, -.012], .058, .046),
  ]],
  [.02, [ // arm and hand
    limb([.180, 1.432, -.004], [.296, 1.165, -.012], .045, .037), limb([.296, 1.165, -.012], [.386, .925, .03], .036, .023),
    ellipsoid([.408, .862, .042], [.021, .055, .036], [.3, -1, .16]), limb([.40, .845, .056], [.437, .765, .062], .015, .011), limb([.415, .84, .042], [.448, .757, .046], .015, .011), limb([.418, .845, .026], [.446, .768, .03], .014, .010), limb([.387, .895, .058], [.40, .825, .086], .014, .011),
  ]],
  [.03, [ // leg and foot
    limb([.082, .90, .002], [.104, .50, .008], .076, .047), ellipsoid([.106, .498, .030], [.034, .044, .028]), limb([.106, .49, .006], [.117, .085, -.016], .045, .027),
    limb([.119, .058, -.03], [.13, .032, .085], .033, .025), ellipsoid([.134, .024, .105], [.040, .021, .052]), ellipsoid([.118, .046, -.046], [.026, .036, .028]),
  ]],
];

const MUSCLES = {
  chest:[.035, [belly([.016, 1.404, .064], [.200, 1.415, .030], .034, .034), belly([.012, 1.360, .078], [.200, 1.398, .032], .038, .035), belly([.016, 1.318, .083], [.190, 1.372, .036], .035, .032), belly([.028, 1.425, .068], [.030, 1.300, .086], .024, .024), ellipsoid([.076, 1.322, .077], [.064, .034, .026], [.12, 1, 0])]],
  shoulders:[.034, [belly([.172, 1.468, .024], [.246, 1.325, .012], .036, .037), belly([.196, 1.478, -.003], [.256, 1.315, -.004], .040, .043), belly([.172, 1.466, -.032], [.246, 1.330, -.020], .036, .036)]],
  biceps:[.02, [belly([.208, 1.395, .016], [.290, 1.190, .020], .036, .036)]],
  triceps:[.012, [belly([.204, 1.390, -.028], [.276, 1.195, -.036], .034, .034), belly([.238, 1.365, -.018], [.294, 1.225, -.028], .029, .033)]],
  forearms:[.010, [belly([.300, 1.200, .010], [.360, 1.0, .030], .033, .033), belly([.284, 1.165, -.008], [.354, .985, .016], .031, .034), belly([.310, 1.165, -.022], [.366, .985, .008], .028, .031)]],
  traps:[.03, [belly([.018, 1.590, -.030], [.070, 1.470, -.040], .030, .032), belly([.030, 1.520, -.040], [.178, 1.468, -.022], .030, .034), belly([.012, 1.500, -.060], [.150, 1.440, -.060], .036, .026), belly([.018, 1.470, -.072], [.030, 1.385, -.088], .034, .022)]],
  upperBack:[.022, [ellipsoid([.098, 1.380, -.074], [.058, .062, .026], [-.22, 1, 0]), belly([.070, 1.325, -.086], [.178, 1.352, -.052], .030, .024)]],
  midBack:[.02, [belly([.026, 1.415, -.084], [.020, 1.180, -.082], .036, .022), belly([.050, 1.340, -.086], [.024, 1.215, -.088], .030, .017)]],
  lats:[.03, [belly([.158, 1.350, -.030], [.080, 1.085, -.052], .046, .044), ellipsoid([.086, 1.232, -.072], [.056, .100, .026], [.24, 1, 0]), belly([.120, 1.270, -.058], [.050, 1.060, -.072], .044, .022)]],
  lowerBack:[.012, [belly([.030, 1.200, -.072], [.036, .985, -.078], .029, .026)]],
  abs:[.010, [ellipsoid([.034, 1.238, .081], [.037, .034, .018]), ellipsoid([.034, 1.180, .079], [.037, .034, .017]), ellipsoid([.034, 1.122, .076], [.036, .034, .017]), ellipsoid([.031, 1.028, .072], [.035, .072, .019])]],
  obliques:[.02, [belly([.128, 1.262, .030], [.116, .995, .030], .030, .056), belly([.092, 1.215, .058], [.088, .985, .056], .032, .026), belly([.112, 1.290, .052], [.090, 1.180, .062], .026, .022)]],
  glutes:[.03, [ellipsoid([.072, .922, -.056], [.074, .084, .056], [-.2, 1, 0]), ellipsoid([.112, .992, -.026], [.044, .062, .050], [-.12, 1, 0])]],
  quads:[.010, [belly([.092, .915, .036], [.104, .550, .042], .043, .043), belly([.140, .890, .010], [.132, .540, .020], .038, .050), ellipsoid([.074, .602, .032], [.033, .076, .038], [-.12, 1, 0])]],
  hamstrings:[.010, [belly([.114, .870, -.040], [.128, .510, -.028], .040, .042), belly([.070, .870, -.042], [.080, .500, -.026], .038, .042)]],
  adductors:[.012, [belly([.034, .890, .012], [.068, .630, .004], .042, .052)]],
  calves:[.012, [belly([.088, .490, -.026], [.099, .285, -.036], .035, .037), belly([.128, .485, -.024], [.127, .300, -.034], .033, .035), belly([.114, .40, -.028], [.118, .160, -.028], .031, .027)]],
};
const BELLIES = REGIONS.slice(1).map(id => { if (!MUSCLES[id]) throw new Error(`No shape for ${id}`); return MUSCLES[id]; });

const blendAll = (p, [blend, shapes]) => shapes.reduce((d, shape) => smoothMin(d, shape(p), blend), 1);
const bodyDistance = p => BODY.reduce((d, group) => smoothMin(d, blendAll(p, group), .03), 1);
/** Distances of all regions at a point; index 0 is the neutral body. */
function regionDistances(point) {
  const p = [Math.abs(point[0]), point[1], point[2]];
  return [bodyDistance(p), ...BELLIES.map(group => blendAll(p, group))];
}
function distance(point) { const [body, ...muscles] = regionDistances(point); return muscles.reduce((d, value) => smoothMin(d, value, .010), body); }
function gradient(p, e = .0012) { return norm([0, 1, 2].map(axis => { const a = [...p], b = [...p]; a[axis] += e; b[axis] -= e; return distance(a) - distance(b); })); }

// ---------------------------------------------------------------------------
// Mesh
// ---------------------------------------------------------------------------

/** Naive surface nets on a regular grid that contains the plane x = 0. */
function surfaceNets() {
  const min = [-2 * GRID, -.02, -.19], size = [Math.ceil(.51 / GRID), Math.ceil(1.84 / GRID), Math.ceil(.38 / GRID)];
  const [nx, ny, nz] = size, index = (i, j, k) => i + nx * (j + ny * k), at = (i, j, k) => [min[0] + i * GRID, min[1] + j * GRID, min[2] + k * GRID];
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) values[index(i, j, k)] = distance(at(i, j, k));
  const cells = new Int32Array(nx * ny * nz).fill(-1), points = [];
  const corners = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]], edges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corners.map(([a, b, c]) => values[index(i + a, j + b, k + c)]);
    if (v.every(value => value > 0) || v.every(value => value <= 0)) continue;
    const sum = [0, 0, 0]; let hits = 0;
    for (const [a, b] of edges) if ((v[a] > 0) !== (v[b] > 0)) { const t = v[a] / (v[a] - v[b]); hits++; for (let axis = 0; axis < 3; axis++) sum[axis] += corners[a][axis] + (corners[b][axis] - corners[a][axis]) * t; }
    const base = at(i, j, k); cells[index(i, j, k)] = points.length; points.push(base.map((value, axis) => value + sum[axis] / hits * GRID));
  }
  const triangles = [], quad = (a, b, c, d, flip) => { if ([a, b, c, d].some(value => value < 0)) return; triangles.push(...(flip ? [[a, c, b], [a, d, c]] : [[a, b, c], [a, c, d]])); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const inside = values[index(i, j, k)] <= 0, cell = (a, b, c) => cells[index(i - a, j - b, k - c)];
    if (inside !== values[index(i + 1, j, k)] <= 0) quad(cell(0,1,1), cell(0,0,1), cell(0,0,0), cell(0,1,0), !inside);
    if (inside !== values[index(i, j + 1, k)] <= 0) quad(cell(1,0,1), cell(1,0,0), cell(0,0,0), cell(0,0,1), !inside);
    if (inside !== values[index(i, j, k + 1)] <= 0) quad(cell(1,1,0), cell(0,1,0), cell(0,0,0), cell(1,0,0), !inside);
  }
  return { points:points.map(snap), triangles };
}
function snap(point) { let p = point; for (let step = 0; step < 4; step++) { const d = distance(p), n = gradient(p); p = p.map((value, axis) => value - n[axis] * d); } return p; }

/**
 * Cuts a triangle where `field` changes sign. Returns the pieces on both sides.
 * New corners are snapped to the surface so borders stay smooth.
 */
function split(triangle, field) {
  const f = triangle.map(field), positive = f.map(value => value >= 0);
  if (positive.every(Boolean)) return [[triangle], []];
  if (!positive.some(Boolean)) return [[], [triangle]];
  const odd = positive.findIndex((value, i) => value !== positive[(i + 1) % 3] && value !== positive[(i + 2) % 3]);
  const [a, b, c] = [0, 1, 2].map(offset => triangle[(odd + offset) % 3]), [fa, fb, fc] = [0, 1, 2].map(offset => f[(odd + offset) % 3]);
  const cut = (p, q, fp, fq) => p.map((value, axis) => value + (q[axis] - value) * (fp / (fp - fq)));
  const ab = cut(a, b, fa, fb), ac = cut(a, c, fa, fc), tip = [[a, ab, ac]], rest = [[ab, b, c], [ab, c, ac]];
  return positive[odd] ? [tip, rest] : [rest, tip];
}

const OWN = .0025; // a muscle also owns the thin rim where it sinks into the body
const scores = p => { const d = regionDistances(p); d[0] += OWN; return d; };
const nearest = d => d.indexOf(Math.min(...d));

function build() {
  const { points, triangles } = surfaceNets();
  // Keep the half x >= 0. Corners on the cut are placed exactly on the plane.
  let faces = triangles.flatMap(triangle => split(triangle.map(i => points[i]), p => p[0])[0]).map(face => face.map(p => p[0] < 1e-6 ? [0, p[1], p[2]] : p));
  // Split along muscle borders until every triangle belongs to one region.
  const cache = new Map(), cached = p => { const key = p.map(value => Math.round(value * 1e6)).join(); let d = cache.get(key); if (!d) cache.set(key, d = scores(p)); return d; };
  const done = [];
  for (let pass = 0; pass < 4 && faces.length; pass++) {
    const next = [];
    for (const face of faces) {
      const owners = [...new Set(face.map(p => nearest(cached(p))))];
      if (owners.length === 1 || pass === 3) { const middle = [0, 1, 2].map(axis => (face[0][axis] + face[1][axis] + face[2][axis]) / 3); done.push([face, owners.length === 1 ? owners[0] : nearest(cached(middle))]); continue; }
      const [a, b] = owners, field = p => { const d = cached(p); return d[b] - d[a]; };
      const [first, second] = split(face, field);
      if (owners.length === 2) { first.forEach(piece => done.push([piece, a])); second.forEach(piece => done.push([piece, b])); }
      else next.push(...first, ...second);
    }
    faces = next;
  }
  const area = face => Math.hypot(...cross(sub(face[1], face[0]), sub(face[2], face[0]))) / 2;
  const kept = done.filter(([face]) => area(face) > 1e-9);

  // Shared corners per region. Borders keep one copy per side, so colours stay crisp.
  const vertices = [], lookup = new Map(), indices = [];
  for (const [face, region] of kept) {
    const corner = face.map(p => {
      const key = `${region}:${p.map(value => Math.round(value * 1e5)).join()}`;
      if (!lookup.has(key)) { lookup.set(key, vertices.length); vertices.push(describe(p, region)); }
      return lookup.get(key);
    });
    if (new Set(corner).size === 3) indices.push(...corner);
  }
  return { vertices, indices };
}

/** Normal, soft shadow and distance to the next border for one corner. */
function describe(p, region) {
  const normal = gradient(p); if (p[0] === 0) normal[0] = 0;
  const d = scores(p), others = Math.min(...d.filter((_, i) => i !== region));
  let line = Math.min(1, Math.max(0, (others - d[region]) / .009));
  if (region) {
    // Finer lines between the heads of one muscle, and at the middle of the body.
    const parts = BELLIES[region - 1][1].map(shape => shape(p)).sort((a, b) => a - b);
    if (parts.length > 1) line = Math.min(line, .62 + .38 * Math.min(1, (parts[1] - parts[0]) / .010));
    line = Math.min(line, .35 + .65 * Math.min(1, p[0] / .007));
  }
  let open = 0; const steps = [.012, .028, .05, .08];
  for (const step of steps) open += Math.min(1, Math.max(0, distance(p.map((value, axis) => value + normal[axis] * step)) / step));
  return { p, normal:norm(normal), region, line, light:open / steps.length };
}

// ---------------------------------------------------------------------------
// File: uint32 header length, JSON header, vertices (12 bytes each), uint16 indices
// ---------------------------------------------------------------------------

export function encodeModel({ vertices, indices }) {
  const axes = [0, 1, 2], min = axes.map(axis => Math.min(...vertices.map(v => v.p[axis]))), max = axes.map(axis => Math.max(...vertices.map(v => v.p[axis])));
  if (vertices.length > 65535) throw new Error('Too many vertices for 16 bit indices.');
  let header = JSON.stringify({ format:'life-os-body', version:1, regions:REGIONS, vertices:vertices.length, indices:indices.length, min:min.map(v => Number(v.toFixed(6))), max:max.map(v => Number(v.toFixed(6))) });
  header += ' '.repeat((4 - (header.length % 4)) % 4);
  const start = 4 + header.length, bytes = new Uint8Array(start + vertices.length * 12 + indices.length * 2), view = new DataView(bytes.buffer);
  view.setUint32(0, header.length, true); bytes.set(new TextEncoder().encode(header), 4);
  vertices.forEach((v, i) => {
    const o = start + i * 12;
    axes.forEach(axis => { view.setUint16(o + axis * 2, Math.round((v.p[axis] - min[axis]) / (max[axis] - min[axis]) * 65535), true); view.setInt8(o + 8 + axis, Math.round(v.normal[axis] * 127)); });
    view.setUint8(o + 6, v.region); view.setUint8(o + 7, Math.round(v.line * 255)); view.setUint8(o + 11, Math.round(v.light * 255));
  });
  indices.forEach((value, i) => view.setUint16(start + vertices.length * 12 + i * 2, value, true));
  return bytes;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = resolve(dirname(fileURLToPath(import.meta.url)), '../assets/models/body.bin');
  const began = Date.now(), model = build(), bytes = encodeModel(model);
  await mkdir(dirname(target), { recursive:true }); await writeFile(target, bytes);
  console.log(`body.bin: ${model.vertices.length} vertices, ${model.indices.length / 3} triangles, ${Math.round(bytes.length / 1024)} KB, ${((Date.now() - began) / 1000).toFixed(1)} s`);
}
