/**
 * Project Infinity Phase 16 — interactive 3D body.
 *
 * A small WebGL viewer made for one model (assets/models/body.bin, built by
 * scripts/build-body-model.mjs). It draws only when something changes, so an
 * idle page costs no battery. Loaded on demand by muscle-studio.js.
 *
 * Everything above "Viewer" works without a browser and is covered by tests.
 */

/** Same values as the --ms-* colours in assets/css/muscle-studio.css. */
export const LEVEL_COLORS = Object.freeze({ none:'#46566B', indirect:'#5B8BCB', 1:'#6B5530', 2:'#94763F', 3:'#C6A66B', 4:'#EBD9B0' });
const BODY_COLOR = '#2C3849';
const FIELD_OF_VIEW = 26 * Math.PI / 180;
const ZOOM_MIN = 1, ZOOM_MAX = 4, PITCH_MAX = 1.35;
export const VIEW_ANGLES = Object.freeze({ front:0, back:Math.PI, left:Math.PI / 2, right:-Math.PI / 2 });

// ---------------------------------------------------------------------------
// Model and geometry
// ---------------------------------------------------------------------------

/** Reads body.bin. The file holds one half of the body, the other is mirrored. */
export function parseBodyModel(buffer) {
  const view = new DataView(buffer), length = view.getUint32(0, true);
  if (length > 4096 || length + 4 > buffer.byteLength) throw new Error('Unknown body model.');
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const start = 4 + length, indexStart = start + header.vertices * 12;
  if (header.format !== 'life-os-body' || header.version !== 1 || buffer.byteLength !== indexStart + header.indices * 2) throw new Error('Unknown body model.');
  const positions = new Float32Array(header.vertices * 3), regions = new Uint8Array(header.vertices), normals = new Float32Array(header.vertices * 3);
  for (let i = 0; i < header.vertices; i++) {
    const offset = start + i * 12;
    for (let axis = 0; axis < 3; axis++) {
      positions[i * 3 + axis] = header.min[axis] + view.getUint16(offset + axis * 2, true) / 65535 * (header.max[axis] - header.min[axis]);
      normals[i * 3 + axis] = view.getInt8(offset + 8 + axis) / 127;
    }
    regions[i] = view.getUint8(offset + 6);
  }
  return { header, positions, normals, regions, indices:new Uint16Array(buffer.slice(indexStart)), vertexBytes:new Uint8Array(buffer, start, header.vertices * 12) };
}

/** Centre and main direction of each muscle, used to turn the body towards it. */
export function describeRegions(model) {
  const { header, positions, normals, regions } = model;
  const result = Object.fromEntries(header.regions.map(id => [id, { center:[0, 0, 0], normal:[0, 0, 0], count:0 }]));
  regions.forEach((region, i) => { const item = result[header.regions[region]]; item.count++; for (let axis = 0; axis < 3; axis++) { item.center[axis] += positions[i * 3 + axis]; item.normal[axis] += normals[i * 3 + axis]; } });
  for (const item of Object.values(result)) if (item.count) for (const list of [item.center, item.normal]) list.forEach((value, axis) => { list[axis] = value / item.count; });
  return result;
}

/** Yaw that shows a muscle well: from the front, the back or half from the side. */
export function yawFor({ normal }) {
  const [x, , z] = normal, length = Math.hypot(x, z) || 1;
  if (z / length > .45) return .3;
  if (z / length < -.45) return Math.PI - .3;
  return z >= 0 ? .95 : Math.PI - .95;
}

/** Camera position and axes for a view state. */
export function cameraFor({ yaw, pitch, zoom, target }, aspect, size) {
  const fit = Math.max(size.height / 2, size.width / 2 / aspect) * 1.09 / Math.tan(FIELD_OF_VIEW / 2);
  const distance = fit / zoom, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const back = [sy * cp, sp, cy * cp], right = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp];
  return { back, right, up, distance, eye:target.map((value, axis) => value + back[axis] * distance) };
}

/** Column-major view-projection matrix. */
export function matrixFor(camera, aspect) {
  const { eye, right, up, back, distance } = camera, f = 1 / Math.tan(FIELD_OF_VIEW / 2), near = Math.max(.05, distance - 1.6), far = distance + 1.6;
  const dot = axis => -(axis[0] * eye[0] + axis[1] * eye[1] + axis[2] * eye[2]);
  const rows = [[...right, dot(right)].map(v => v * f / aspect), [...up, dot(up)].map(v => v * f)], depth = [...back, dot(back)];
  const a = (far + near) / (near - far), b = 2 * far * near / (near - far);
  const z = depth.map((v, i) => v * a + (i === 3 ? b : 0)), w = depth.map(v => -v);
  return new Float32Array([0, 1, 2, 3].flatMap(column => [rows[0][column], rows[1][column], z[column], w[column]]));
}

/** Ray through a point of the picture; x and y run from -1 to 1, y points up. */
export function rayFor(camera, aspect, x, y) {
  const t = Math.tan(FIELD_OF_VIEW / 2);
  return { origin:camera.eye, direction:[0, 1, 2].map(axis => camera.right[axis] * x * t * aspect + camera.up[axis] * y * t - camera.back[axis]) };
}

/** Region id under a ray, or null when it misses the body. */
export function pickRegion(model, { origin, direction }) {
  const { positions, indices, regions, header } = model;
  let nearest = Infinity, found = null;
  for (const side of [1, -1]) {
    const ox = origin[0] * side, oy = origin[1], oz = origin[2], dx = direction[0] * side, dy = direction[1], dz = direction[2];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3, ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
      const e1x = positions[b] - ax, e1y = positions[b + 1] - ay, e1z = positions[b + 2] - az, e2x = positions[c] - ax, e2y = positions[c + 1] - ay, e2z = positions[c + 2] - az;
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const distance = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (distance > 0 && distance < nearest) { nearest = distance; found = regions[indices[i]]; }
    }
  }
  return found === null ? null : header.regions[found];
}

// ---------------------------------------------------------------------------
// Viewer
// ---------------------------------------------------------------------------

const VERTEX = count => `
attribute vec3 aPosition; attribute vec2 aMeta; attribute vec3 aNormal; attribute float aLight;
uniform mat4 uMatrix; uniform vec3 uMin, uSpan, uRight, uUp, uBack; uniform float uSide, uSelected; uniform vec3 uColors[${count}];
varying vec3 vColor, vNormal; varying float vLine, vLight, vSelected;
void main() {
  vec3 p = uMin + aPosition * uSpan; p.x *= uSide; vec3 n = aNormal; n.x *= uSide;
  vNormal = vec3(dot(n, uRight), dot(n, uUp), dot(n, uBack)); vColor = uColors[int(aMeta.x + .5)]; vLine = aMeta.y / 255.0;
  vLight = aLight; vSelected = abs(aMeta.x - uSelected) < .5 ? 1.0 : 0.0; gl_Position = uMatrix * vec4(p, 1.0);
}`;
// Lights are fixed to the camera, so every side is lit the same way.
const FRAGMENT = `precision mediump float;
varying vec3 vColor, vNormal; varying float vLine, vLight, vSelected;
void main() {
  vec3 n = normalize(vNormal); float key = max(dot(n, normalize(vec3(-.45, .65, .62))), 0.0), fill = max(dot(n, normalize(vec3(.75, .05, .5))), 0.0);
  float rim = pow(1.0 - max(n.z, 0.0), 3.0), shine = pow(max(dot(n, normalize(vec3(-.28, .42, .86))), 0.0), 26.0);
  float ambient = mix(.35, 1.0, vLight), line = smoothstep(0.0, .85, vLine);
  vec3 base = pow(vColor, vec3(2.2)) * mix(1.0, 1.12, vSelected);
  vec3 color = base * (ambient * (.27 + .11 * n.y) + key * .82 * mix(.6, 1.0, vLight)) + base * fill * vec3(.26, .31, .38);
  color += vec3(.55, .64, .76) * rim * .16 * ambient + vec3(1.0, .96, .88) * shine * .10 * line;
  color *= mix(.30, 1.0, line);
  color = mix(color, vec3(.96, .96, .94), vSelected * (1.0 - smoothstep(.10, .34, vLine)));
  gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
}`;

const rgb = hex => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
/** Shortest way round, so a turn never takes more than half a circle. */
const closest = (angle, reference) => angle + Math.round((reference - angle) / (2 * Math.PI)) * 2 * Math.PI;

function compile(gl, count) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX(count)], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader error');
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Program error');
  return program;
}

/** options: { onSelect(id), onView(), onLost(), label() } */
export async function createBodyViewer({ onSelect, onView, onLost, label }) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias:true, alpha:true, powerPreference:'low-power' });
  if (!gl) throw new Error('WebGL is not available.');
  const response = await fetch(new URL('../../assets/models/body.bin', import.meta.url));
  if (!response.ok) throw new Error(`Body model: HTTP ${response.status}`);
  const model = parseBodyModel(await response.arrayBuffer()), { header } = model, places = describeRegions(model);

  const program = compile(gl, header.regions.length), uniform = name => gl.getUniformLocation(program, name);
  const uniforms = Object.fromEntries(['uMatrix','uMin','uSpan','uRight','uUp','uBack','uSide','uSelected','uColors'].map(name => [name, uniform(name)]));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, model.vertexBytes, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
  const attribute = (name, size, type, normalized, offset) => { const place = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, size, type, normalized, 12, offset); };
  attribute('aPosition', 3, gl.UNSIGNED_SHORT, true, 0); attribute('aMeta', 2, gl.UNSIGNED_BYTE, false, 6); attribute('aNormal', 3, gl.BYTE, true, 8); attribute('aLight', 1, gl.UNSIGNED_BYTE, true, 11);
  gl.uniform3fv(uniforms.uMin, header.min); gl.uniform3fv(uniforms.uSpan, header.max.map((value, axis) => value - header.min[axis]));
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);

  const size = { height:header.max[1] - header.min[1], width:header.max[0] * 2 }, middle = [0, (header.max[1] + header.min[1]) / 2, 0];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const state = { yaw:.35, pitch:.06, zoom:1, focus:middle }, goal = { ...state };
  let selected = null, frame = 0, previous = 0, moving = false, slowFrames = 0;
  const colors = new Float32Array(header.regions.length * 3);

  // The further in, the more the camera centres on the selected muscle.
  const view = () => { const pull = clamp((state.zoom - 1) / .8, 0, 1); return { ...state, target:middle.map((value, axis) => value + (state.focus[axis] - value) * pull) }; };
  const aspect = () => canvas.clientWidth / Math.max(1, canvas.clientHeight);
  function draw(now) {
    frame = 0;
    if (!canvas.isConnected || !canvas.clientWidth || gl.isContextLost()) return;
    if (moving) {
      // Weak devices get fewer pixels instead of a jerky picture.
      if (previous && now - previous > 45 && now - previous < 500) slowFrames++;
      const step = still.matches ? 1 : 1 - Math.exp(-Math.min(50, now - previous || 16) / 90); previous = now;
      for (const key of ['yaw','pitch','zoom']) state[key] += (goal[key] - state[key]) * step;
      state.focus = state.focus.map((value, axis) => value + (goal.focus[axis] - value) * step);
      const rest = Math.abs(goal.yaw - state.yaw) + Math.abs(goal.pitch - state.pitch) + Math.abs(goal.zoom - state.zoom) + Math.hypot(...goal.focus.map((value, axis) => value - state.focus[axis]));
      if (rest < .002) { Object.assign(state, goal); moving = false; } else frame = requestAnimationFrame(draw);
    }
    const ratio = Math.min(slowFrames > 12 ? 1 : 2, window.devicePixelRatio || 1), width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const camera = cameraFor(view(), aspect(), size);
    gl.viewport(0, 0, width, height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uniforms.uMatrix, false, matrixFor(camera, aspect()));
    gl.uniform3fv(uniforms.uRight, camera.right); gl.uniform3fv(uniforms.uUp, camera.up); gl.uniform3fv(uniforms.uBack, camera.back);
    gl.uniform3fv(uniforms.uColors, colors); gl.uniform1f(uniforms.uSelected, selected ? header.regions.indexOf(selected) : -1);
    for (const side of [1, -1]) { gl.frontFace(side === 1 ? gl.CCW : gl.CW); gl.uniform1f(uniforms.uSide, side); gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_SHORT, 0); }
  }
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function moveTo(change) { Object.assign(goal, change); goal.pitch = clamp(goal.pitch, -PITCH_MAX, PITCH_MAX); goal.zoom = clamp(goal.zoom, ZOOM_MIN, ZOOM_MAX); if (!moving) previous = 0; moving = true; redraw(); onView(); }
  /** Direct manipulation follows the finger without easing. */
  function dragTo(change) { moveTo(change); Object.assign(state, goal); }

  // Pointer: a mouse or a sideways finger turns, two fingers zoom, a tap selects.
  // Moving a finger up or down still scrolls the page (touch-action:pan-y).
  const pointers = new Map(); let travelled = 0, pinch = 0;
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', event => { canvas.setPointerCapture(event.pointerId); if (!pointers.size) travelled = 0; pointers.set(event.pointerId, { x:event.clientX, y:event.clientY }); if (pointers.size === 2) { pinch = spread(); travelled = 99; } });
  canvas.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId); if (!last) return;
    const dx = event.clientX - last.x, dy = event.clientY - last.y; pointers.set(event.pointerId, { x:event.clientX, y:event.clientY }); travelled += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) { const now = spread(); if (pinch > 0) dragTo({ zoom:goal.zoom * now / pinch }); pinch = now; }
    else if (pointers.size === 1 && travelled > 6) dragTo({ yaw:goal.yaw - dx * .009, pitch:goal.pitch + dy * .007 });
  });
  const release = event => { pointers.delete(event.pointerId); pinch = 0; };
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerup', event => {
    const tapped = pointers.size === 1 && travelled <= 6; release(event);
    if (!tapped) return;
    const box = canvas.getBoundingClientRect(), x = (event.clientX - box.left) / box.width * 2 - 1, y = 1 - (event.clientY - box.top) / box.height * 2;
    const id = pickRegion(model, rayFor(cameraFor(view(), aspect(), size), aspect(), x, y));
    if (id && id !== header.regions[0]) { goal.focus = places[id].center.map((value, axis) => axis ? value : 0); moveTo({}); onSelect(id); }
  });
  // The wheel scrolls the page until the body has been clicked or tabbed to.
  canvas.addEventListener('wheel', event => { if (!event.ctrlKey && document.activeElement !== canvas) return; event.preventDefault(); moveTo({ zoom:goal.zoom * Math.exp(-event.deltaY * .0015) }); }, { passive:false });
  canvas.addEventListener('keydown', event => {
    const change = { ArrowLeft:{ yaw:goal.yaw + .3 }, ArrowRight:{ yaw:goal.yaw - .3 }, ArrowUp:{ pitch:goal.pitch - .2 }, ArrowDown:{ pitch:goal.pitch + .2 }, '+':{ zoom:goal.zoom * 1.25 }, '-':{ zoom:goal.zoom * .8 }, Home:{ yaw:0, pitch:.06, zoom:1 } }[event.key];
    if (change) { event.preventDefault(); moveTo(change); }
  });
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); onLost(); });
  new ResizeObserver(redraw).observe(canvas);
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img');

  return {
    element:canvas,
    /** levels: muscle id -> colour level, selected: muscle id */
    update({ levels, selected:next }) {
      header.regions.forEach((id, index) => colors.set(rgb(index === 0 ? BODY_COLOR : LEVEL_COLORS[levels[id]] ?? LEVEL_COLORS.none), index * 3));
      selected = header.regions.includes(next) ? next : null;
      canvas.setAttribute('aria-label', label()); redraw();
    },
    reveal(id) { const place = places[id]; if (place?.count) moveTo({ yaw:closest(yawFor(place), goal.yaw), pitch:.06, focus:[0, place.center[1], 0] }); },
    show(name) { moveTo({ yaw:closest(VIEW_ANGLES[name], goal.yaw), pitch:.06 }); },
    /** Name of the fixed view the body is turned to, or null in between. */
    view() { return Object.keys(VIEW_ANGLES).find(name => Math.abs(closest(VIEW_ANGLES[name], goal.yaw) - goal.yaw) < .02 && Math.abs(goal.pitch - .06) < .02) ?? null; },
    zoom(factor) { moveTo({ zoom:goal.zoom * factor }); },
    reset() { moveTo({ yaw:closest(0, goal.yaw), pitch:.06, zoom:1, focus:middle }); },
    /** Current view, for tests. */
    snapshot:() => ({ yaw:goal.yaw, pitch:goal.pitch, zoom:goal.zoom, selected }),
  };
}
