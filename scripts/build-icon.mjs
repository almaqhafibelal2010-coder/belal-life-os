/** Draws the app icon of Belal Life OS as vector graphics. One solid golden B; the near side of an orbit rises through its waist to a bright point. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const RX = 424, RY = 152, TURN = -38, L = 322, TOP = 226, R1 = 137, R2 = 150, MID = TOP + 2 * R1, BOTTOM = MID + 2 * R2 - 14;
const arc = (rx, outer, inner, front) => `M${-rx} 0A${rx} ${outer} 0 0 ${front ? 0 : 1} ${rx} 0A${rx} ${inner} 0 0 ${front ? 1 : 0} ${-rx} 0Z`;
const bar = (top, bottom, right, r) => `M${L + 20} ${top}H${right - r}a${r} ${r} 0 0 1 0 ${bottom - top}H${L + 20}a20 20 0 0 1-20-20V${top + 20}a20 20 0 0 1 20-20Z`;
const at = degrees => { const t = degrees * Math.PI / 180, a = TURN * Math.PI / 180, x = RX * Math.cos(t), y = RY * Math.sin(t); return [512 + x * Math.cos(a) - y * Math.sin(a), 512 + x * Math.sin(a) + y * Math.cos(a)].map(n => +n.toFixed(1)); };
/** @param simple for very small sizes: bolder orbit, no far side  @param scale 0.86 keeps everything inside the safe circle of Android  @param plain without background */
export function icon({ simple = false, scale = 1, plain = false } = {}) {
  const thick = simple ? 66 : 48, gap = simple ? 34 : 23, planet = simple ? 58 : 44, [px, py] = at(-2), turn = `transform="translate(512 512) rotate(${TURN})"`;
  const letter = bar(TOP, MID + 12, L + 390, (MID + 12 - TOP) / 2) + bar(MID - 14, BOTTOM, L + 440, (BOTTOM - MID + 14) / 2) + `M${L} ${MID - 60}h60v120h-60Z`, hole = `M${L + 104} ${TOP + 94}h112a46 46 0 0 1 0 92h-112Z`;
  const near = arc(RX, RY + thick / 2, RY - thick / 2, true), clear = `<path ${turn} d="${near}" stroke="#000" stroke-width="${2 * gap}" stroke-linejoin="round"/><circle cx="${px}" cy="${py}" r="${planet + gap}"/>`;
  const art = `<g mask="url(#m2)" clip-path="url(#left)">${simple ? '' : `<path ${turn} d="${arc(RX, RY + 7, RY - 7, false)}" fill="url(#orbit)" stroke="url(#orbit)" stroke-width="5" stroke-linejoin="round"/>`}</g>
<path d="${letter}" fill="url(#gold)" mask="url(#m1)"/>
<g mask="url(#m3)"><path ${turn} d="${near}" fill="url(#orbit)" stroke="url(#orbit)" stroke-width="5" stroke-linejoin="round"/></g>
<circle cx="${px}" cy="${py}" r="${planet}" fill="url(#light)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>
<linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="330" y1="800" x2="720" y2="220"><stop offset="0" stop-color="#A78346"/><stop offset=".5" stop-color="#CFB076"/><stop offset="1" stop-color="#F1DFB6"/></linearGradient>
<linearGradient id="orbit" gradientUnits="userSpaceOnUse" x1="180" y1="770" x2="850" y2="250"><stop offset="0" stop-color="#94723B"/><stop offset=".5" stop-color="#D3B47A"/><stop offset="1" stop-color="#FFF1D0"/></linearGradient>
<radialGradient id="light" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#FFFAEC"/><stop offset="1" stop-color="#F0DBAA"/></radialGradient>
<radialGradient id="obsidian" cx=".5" cy=".24" r=".9"><stop offset="0" stop-color="#1A1D24"/><stop offset=".5" stop-color="#0C0E12"/><stop offset="1" stop-color="#040507"/></radialGradient>
<mask id="m1" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><path fill="#fff" d="M0 0H1024V1024H0Z"/><path d="${hole}"/>${clear}</mask>
<mask id="m2" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><path fill="#fff" d="M0 0H1024V1024H0Z"/><path d="${letter}" stroke="#000" stroke-width="46"/></mask>
<mask id="m3" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><path fill="#fff" d="M0 0H1024V1024H0Z"/><circle cx="${px}" cy="${py}" r="${planet + gap}"/></mask>
<clipPath id="left"><path d="M0 0H${L + 60}V1024H0Z"/></clipPath>
</defs>
${plain ? '' : '<path d="M0 0H1024V1024H0Z" fill="url(#obsidian)"/>\n'}<g transform="translate(512 512) scale(${scale}) translate(-512 -490)">
${art}
</g>
</svg>
`;
}
const target = fileURLToPath(new URL('../assets/icon/', import.meta.url));
mkdirSync(target, { recursive:true });
for (const [name, options] of Object.entries({ 'icon':{}, 'icon-small':{ simple:true, scale:1.08 }, 'icon-maskable':{ scale:.86 } })) writeFileSync(`${target}${name}.svg`, icon(options));
