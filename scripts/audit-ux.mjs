/**
 * Auditoría UX/UI de solo lectura (Hito 5): capturas y mediciones de
 * accesibilidad de 24 vistas (9 sin sesión y 15 con la cuenta de evaluación).
 * Es el método de docs/UX_UI_AUDIT.md (v1) y se reutiliza tal cual para la v2.
 *
 * Por cada vista guarda <nombre>.png y <nombre>.json en <outDir>: contraste de
 * cada texto, controles sin etiqueta, elementos sin nombre accesible, foco,
 * encabezados, regiones y texto de menos de 12 px.
 *
 * Uso (con la app en marcha):
 *   W=1440 H=900 node scripts/audit-ux.mjs <outDir> [BASE_URL]
 *   W=390  H=844 node scripts/audit-ux.mjs <outDir> [BASE_URL]
 * Los identificadores de las vistas salen de scripts/audit-ux.ids.json
 * (o de la variable IDS con el mismo JSON).
 *
 * Solo navega con GET; el único formulario que envía es el de inicio de sesión.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [outDir, BASE = 'http://localhost:3000'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const width = Number(process.env.W || 390);
const height = Number(process.env.H || 844);
const mobile = width < 1024;
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(outDir, 'chrome-'));
const chrome = spawn('google-chrome', [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl;
for (let i = 0; i < 80 && !wsUrl; i++) {
    try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
    } catch { /* arrancando */ }
    if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
});
const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval');
    return r.result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

async function goto(url, settle = 2500) {
    events.length = 0;
    await send('Page.navigate', { url });
    for (let i = 0; i < 300 && !events.some((e) => e.method === 'Page.loadEventFired'); i++) await sleep(100);
    await sleep(settle);
}

const AUDIT = String.raw`(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[popover]:not(:popover-open)') && !el.closest('details:not([open]) > :not(summary)'); };
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const parse = (c) => { if (!c) return null; if (cache.has(c)) return cache.get(c); cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data; const v = { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; cache.set(c, v); return v; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => { let e = el; while (e) { const s = getComputedStyle(e);
      if (s.backgroundImage && s.backgroundImage !== 'none') return null;
      const c = parse(s.backgroundColor); if (c && c.a > 0.5) return c; e = e.parentElement; }
    return { r: 255, g: 255, b: 255, a: 1 }; };
  const sel = (el) => { const t = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    return el.tagName.toLowerCase() + (t ? ' «' + t + '»' : ''); };
  // Contraste
  const contrast = []; const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el) || ['SCRIPT','STYLE','SVG','PATH'].includes(el.tagName)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!own) continue;
    const s = getComputedStyle(el); const fg = parse(s.color); const bg = bgOf(el); if (!fg || !bg) continue;
    const size = parseFloat(s.fontSize); const bold = Number(s.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const r = ratio(fg, bg); const need = large ? 3 : 4.5;
    if (r < need) { const key = s.color + '|' + s.backgroundColor + '|' + own.slice(0, 30);
      if (!seen.has(key)) { seen.add(key); contrast.push({ ratio: +r.toFixed(2), need, size, color: s.color, text: own.slice(0, 60), cls: (el.className?.baseVal ?? el.className ?? '').toString().slice(0, 90) }); } }
  }
  // Letra pequeña
  const tiny = []; for (const el of document.querySelectorAll('body *')) { if (!vis(el)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim(); if (!own) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 12) tiny.push(fs + 'px «' + own.slice(0, 40) + '»'); }
  // Etiquetas de formulario
  const unlabeled = [];
  for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=submit]), select, textarea')) {
    if (!vis(el)) continue;
    const ok = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label') || (el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]'));
    if (!ok) unlabeled.push(sel(el) + (el.placeholder ? ' (solo placeholder)' : ''));
  }
  // Nombres accesibles
  const noname = [];
  for (const el of document.querySelectorAll('a[href], button, [role=button]')) {
    if (!vis(el)) continue;
    const name = (el.getAttribute('aria-label') || el.innerText || el.title || '').replace(/[\p{Extended_Pictographic}️\s]/gu, '');
    if (!name) noname.push(el.outerHTML.slice(0, 120));
  }
  // Emojis como único contenido visible con nombre solo en title
  // Foco visible
  const nofocus = []; let focusTotal = 0;
  for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary')) {
    if (!vis(el) || el.disabled) continue; focusTotal++;
    const before = getComputedStyle(el); const b = { o: before.outlineStyle + before.outlineWidth, sh: before.boxShadow, bc: before.borderColor, bg: before.backgroundColor };
    el.focus({ preventScroll: true });
    const a = getComputedStyle(el);
    const visible = (a.outlineStyle !== 'none' && parseFloat(a.outlineWidth) > 0) || a.boxShadow !== b.sh || a.borderColor !== b.bc || a.backgroundColor !== b.bg;
    if (!visible) nofocus.push(sel(el));
    el.blur();
  }
  // Encabezados y estructura
  const headings = [...document.querySelectorAll('h1,h2,h3,h4')].filter(vis).map((h) => h.tagName + ' ' + h.innerText.trim().replace(/\s+/g, ' ').slice(0, 60));
  const landmarks = { main: document.querySelectorAll('main').length, nav: document.querySelectorAll('nav').length, header: document.querySelectorAll('header').length, footer: document.querySelectorAll('footer').length };
  const imgsNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
  const hoverOnly = [...document.querySelectorAll('[title]')].filter(vis).map((e) => sel(e) + ' title=«' + e.title.slice(0, 50) + '»').slice(0, 15);
  return { title: document.title, h: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth,
    contrast: contrast.sort((a, b) => a.ratio - b.ratio).slice(0, 40), contrastCount: contrast.length,
    tiny: [...new Set(tiny)].slice(0, 15), unlabeled, noname: noname.slice(0, 10), nofocus: [...new Set(nofocus)].slice(0, 25), nofocusCount: nofocus.length, focusTotal,
    headings, landmarks, imgsNoAlt, titles: hoverOnly };
})()`;

async function audit(name, url, action) {
    await goto(url);
    if (action) { await evaluate(action); await sleep(1500); }
    const data = await evaluate(AUDIT);
    data.url = url;
    // Volver arriba y desenfocar tras la prueba de foco
    await evaluate('document.activeElement?.blur(); scrollTo(0,0); true');
    const h = Math.min(data.h, 6000);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: h, scale: 1 } });
    writeFileSync(join(outDir, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
    writeFileSync(join(outDir, `${name}.json`), JSON.stringify(data, null, 1));
    console.log(`${name}: h=${data.h} contraste=${data.contrastCount} sinEtiqueta=${data.unlabeled.length} sinNombre=${data.noname.length} sinFoco=${data.nofocusCount}/${data.focusTotal} h1=${data.headings.filter((x) => x.startsWith('H1')).length}`);
}

const I = JSON.parse(process.env.IDS || readFileSync(new URL('./audit-ux.ids.json', import.meta.url), 'utf8'));
const pub = [
    ['p-home', '/'], ['p-requests', '/?tab=requests'], ['p-workshops', '/?tab=workshops'],
    ['p-login', '/login'], ['p-signup', '/login?mode=signup'], ['p-login-error', '/login?error=Credenciales%20incorrectas'],
    ['p-service', `/services/${I.other}`], ['p-user', `/users/${I.otherUser}`],
    ['p-empty', '/?q=zzzzqqq'],
];
for (const [n, u] of pub) await audit(n, BASE + u);

// Inicio de sesión
await goto(BASE + '/login');
await evaluate(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  const e = document.querySelector('#login-email'), p = document.querySelector('#login-password');
  set.call(e, 'admin@gmail.com'); e.dispatchEvent(new Event('input', { bubbles: true }));
  set.call(p, '123456'); p.dispatchEvent(new Event('input', { bubbles: true }));
  e.form.requestSubmit(); return 1; })()`);
await sleep(6000);

const priv = [
    ['l-home', '/'],
    ['l-filters', `/?category=Idiomas&modality=ONLINE&universityId=${I.ucm}&q=ingl`],
    ['l-service-other', `/services/${I.other}`],
    ['l-service-own', `/services/${I.own}`],
    ['l-service-edit', `/services/${I.own}/edit`],
    ['l-service-edit-error', `/services/${I.own}/edit?error=El%20t%C3%ADtulo%20es%20demasiado%20corto`],
    ['l-new', '/services/new'],
    ['l-exchanges', '/exchanges'],
    ['l-ex-accepted', `/exchanges/${I.exAccepted}`],
    ['l-ex-workshop', `/exchanges/${I.exWorkshop}`],
    ['l-ex-completed', `/exchanges/${I.exCompleted}`],
    ['l-ex-completed-prov', `/exchanges/${I.exCompletedProv}`],
    ['l-profile', '/profile'],
    ['l-user-self', `/users/${I.admin}`],
    ['l-user-other', `/users/${I.otherUser}`],
];
for (const [n, u] of priv) await audit(n, BASE + u);
ws.close();
chrome.kill();
await sleep(1000);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* temporal */ }
