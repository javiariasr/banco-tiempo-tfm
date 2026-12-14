#!/usr/bin/env node
/**
 * Medición con Lighthouse (Hito 5, evaluación antes/después).
 *
 * Mide un conjunto fijo de páginas en móvil y escritorio, varias pasadas por
 * página, y guarda la pasada mediana (por rendimiento) de cada combinación:
 *
 *   docs/lighthouse/<ETIQUETA>/<página>-<formato>.json   informe sin capturas (va a git)
 *   docs/lighthouse/<ETIQUETA>/html/<página>-<formato>.html  informe visual (no va a git)
 *   docs/lighthouse/<ETIQUETA>/RESUMEN.md                tabla para la memoria del TFM
 *
 * Mide sobre el build de producción: con `next dev` el rendimiento no es
 * representativo (código sin minificar y herramientas de desarrollo cargadas).
 *
 * Las páginas privadas se miden con la sesión de la cuenta de evaluación: el
 * script inicia sesión en un Chrome aparte y pasa la cookie a Lighthouse.
 * SOLO LECTURA: únicamente envía el formulario de inicio de sesión.
 *
 * Uso (con `npm run build && npx next start -p 3457` en marcha):
 *   BASE_URL=http://localhost:3457 LABEL=v1 npm run lighthouse
 *   RUNS=1 PAGES=portada,login npm run lighthouse     (prueba rápida)
 *
 * Variables: BASE_URL, LABEL, RUNS (3), PAGES (todas), FORMS (mobile,desktop),
 * CHECK_EMAIL, CHECK_PASSWORD, CHROME_BIN, LIGHTHOUSE_VERSION.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3457').replace(/\/$/, '');
const LABEL = process.env.LABEL || 'v1';
const RUNS = Number(process.env.RUNS || 3);
const FORMS = (process.env.FORMS || 'mobile,desktop').split(',');
const EMAIL = process.env.CHECK_EMAIL || 'admin@gmail.com';
const PASSWORD = process.env.CHECK_PASSWORD || '123456';
const CHROME_BIN = process.env.CHROME_BIN || 'google-chrome';
const LH_VERSION = process.env.LIGHTHOUSE_VERSION || '13.7.0';
const OUT_DIR = join('docs', 'lighthouse', LABEL);
const PORT = 9800 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Páginas medidas. `find` localiza el identificador siguiendo enlaces desde `from`.
const PAGES = [
    { name: 'portada', path: '/', auth: false },
    { name: 'login', path: '/login', auth: false },
    { name: 'servicio', find: /^\/services\/[\w-]{36}$/, from: '/', auth: false },
    { name: 'perfil-publico', find: /^\/users\/[\w-]{36}$/, from: '/', auth: false },
    { name: 'inicio-con-sesion', path: '/', auth: true },
    { name: 'intercambios', path: '/exchanges', auth: true },
    { name: 'intercambio', find: /^\/exchanges\/[\w-]{36}$/, from: '/exchanges', auth: true },
    { name: 'mi-perfil', path: '/profile', auth: true },
].filter((p) => !process.env.PAGES || process.env.PAGES.split(',').includes(p.name));

// ---------- 1. Sesión e identificadores (Chrome por protocolo DevTools) ----------
async function prepare() {
    const profileDir = mkdtempSync(join(tmpdir(), 'lh-prep-'));
    const chrome = spawn(
        CHROME_BIN,
        ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'],
        { stdio: 'ignore' }
    );
    const close = async () => {
        const exited = new Promise((r) => chrome.once('exit', r));
        try {
            chrome.kill();
        } catch {
            /* ya cerrado */
        }
        await Promise.race([exited, sleep(3000)]);
        try {
            rmSync(profileDir, { recursive: true, force: true, maxRetries: 3 });
        } catch {
            /* sin importancia: es un directorio temporal */
        }
    };
    let wsUrl;
    for (let i = 0; i < 75 && !wsUrl; i++) {
        try {
            const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
            wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
        } catch {
            /* arrancando */
        }
        if (!wsUrl) await sleep(200);
    }
    if (!wsUrl) {
        await close();
        throw new Error('Chrome no responde');
    }
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    let seq = 0;
    const pending = new Map();
    let loaded = false;
    ws.addEventListener('message', (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && pending.has(msg.id)) {
            pending.get(msg.id)(msg);
            pending.delete(msg.id);
        } else if (msg.method === 'Page.loadEventFired') loaded = true;
    });
    const send = (method, params = {}) =>
        new Promise((resolve) => {
            const id = ++seq;
            pending.set(id, resolve);
            ws.send(JSON.stringify({ id, method, params }));
        });
    const evaluate = async (expression) =>
        (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
    const goto = async (path) => {
        loaded = false;
        await send('Page.navigate', { url: BASE_URL + path });
        for (let i = 0; i < 300 && !loaded; i++) await sleep(100);
        await sleep(1500);
    };
    const findLink = async (from, re) => {
        await goto(from);
        const links = await evaluate(`[...document.querySelectorAll('a[href^="/"]')].map((a) => new URL(a.href).pathname)`);
        return (links || []).find((l) => re.test(l));
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');

    const resolved = {};
    for (const p of PAGES.filter((p) => p.find && !p.auth)) resolved[p.name] = await findLink(p.from, p.find);

    let cookie = null;
    if (PAGES.some((p) => p.auth)) {
        await goto('/login');
        await evaluate(`(() => {
            const email = document.querySelector('input[name=email]');
            const set = (el, v) => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
                el.dispatchEvent(new Event('input', { bubbles: true }));
            };
            set(email, ${JSON.stringify(EMAIL)});
            set(email.form.querySelector('input[name=password]'), ${JSON.stringify(PASSWORD)});
            email.form.requestSubmit();
            return true;
        })()`);
        for (let i = 0; i < 60; i++) {
            await sleep(500);
            if ((await evaluate('location.pathname')) !== '/login') break;
        }
        const { result } = await send('Network.getCookies', { urls: [BASE_URL] });
        cookie = (result?.cookies || []).map((c) => `${c.name}=${c.value}`).join('; ');
        if (!cookie.includes('auth-token')) throw new Error('No se ha podido iniciar sesión con la cuenta de evaluación');
        for (const p of PAGES.filter((p) => p.find && p.auth)) resolved[p.name] = await findLink(p.from, p.find);
    }
    ws.close();
    await close();
    return { resolved, cookie };
}

// ---------- 2. Lighthouse ----------
function runLighthouse(url, form, cookie, outBase) {
    const args = [
        '--yes',
        `lighthouse@${LH_VERSION}`,
        url,
        '--only-categories=performance,accessibility,best-practices',
        '--output=json',
        '--output=html',
        `--output-path=${outBase}`,
        '--chrome-flags=--headless=new',
        '--locale=es',
        '--quiet',
    ];
    if (form === 'desktop') args.push('--preset=desktop');
    if (cookie) {
        const headersFile = `${outBase}.headers.json`;
        writeFileSync(headersFile, JSON.stringify({ Cookie: cookie }));
        args.push(`--extra-headers=${headersFile}`);
    }
    const r = spawnSync('npx', args, { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, CHROME_PATH: process.env.CHROME_PATH || '/usr/bin/google-chrome' } });
    if (r.status !== 0) throw new Error(`Lighthouse ha fallado en ${url} (${form}): ${String(r.stderr).slice(-400)}`);
    return JSON.parse(readFileSync(`${outBase}.report.json`, 'utf8'));
}

// Quita capturas y trazas: el JSON queda en decenas de KB en lugar de cientos
function trim(report) {
    // La cookie de sesión con la que se miden las páginas privadas no puede acabar en git
    delete report.configSettings?.extraHeaders;
    for (const id of ['screenshot-thumbnails', 'final-screenshot', 'script-treemap-data']) delete report.audits[id];
    delete report.fullPageScreenshot;
    delete report.timing;
    delete report.i18n;
    return report;
}

const score = (r, cat) => Math.round((r.categories[cat]?.score ?? 0) * 100);
const metric = (r, id) => r.audits[id]?.numericValue;
const failing = (r, cat) =>
    r.categories[cat].auditRefs
        .filter((ref) => ref.weight > 0)
        .map((ref) => r.audits[ref.id])
        .filter((a) => a && a.score !== null && a.score < 1 && a.scoreDisplayMode !== 'notApplicable')
        .map((a) => a.id);

// ---------- Principal ----------
console.log(`Lighthouse ${LH_VERSION} → ${BASE_URL} · etiqueta ${LABEL} · ${RUNS} pasada(s)`);
const { resolved, cookie } = await prepare();
mkdirSync(join(OUT_DIR, 'html'), { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'lh-runs-'));
const rows = [];

for (const page of PAGES) {
    const path = page.path ?? resolved[page.name];
    if (!path) {
        console.log(`  ⚠️  ${page.name}: no se ha encontrado ninguna página que medir`);
        continue;
    }
    for (const form of FORMS) {
        const runs = [];
        for (let i = 0; i < RUNS; i++) {
            const base = join(tmp, `${page.name}-${form}-${i}`);
            runs.push({ base, report: runLighthouse(BASE_URL + path, form, page.auth ? cookie : null, base) });
            process.stdout.write('.');
        }
        runs.sort((a, b) => score(a.report, 'performance') - score(b.report, 'performance'));
        const median = runs[Math.floor(runs.length / 2)];
        const name = `${page.name}-${form}`;
        writeFileSync(join(OUT_DIR, `${name}.json`), JSON.stringify(trim(median.report), null, 1));
        copyFileSync(`${median.base}.report.html`, join(OUT_DIR, 'html', `${name}.html`));
        const r = median.report;
        rows.push({
            page: page.name,
            path: page.path ?? path.replace(/[\w-]{36}/, '[id]'),
            form,
            perf: score(r, 'performance'),
            perfRange: runs.map((x) => score(x.report, 'performance')),
            a11y: score(r, 'accessibility'),
            bp: score(r, 'best-practices'),
            lcp: metric(r, 'largest-contentful-paint'),
            tbt: metric(r, 'total-blocking-time'),
            cls: metric(r, 'cumulative-layout-shift'),
            a11yFails: failing(r, 'accessibility'),
        });
        console.log(` ${name}: rendimiento ${rows.at(-1).perf} · accesibilidad ${rows.at(-1).a11y} · buenas prácticas ${rows.at(-1).bp}`);
    }
}
rmSync(tmp, { recursive: true, force: true });

// ---------- 3. Resumen ----------
const s = (ms) => (ms / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' s';
const md = [
    `# Lighthouse — ${LABEL}`,
    '',
    `Generado con \`npm run lighthouse\` el ${new Date().toLocaleString('es-ES')} sobre ${BASE_URL} (build de producción).`,
    `Lighthouse ${LH_VERSION}, ${RUNS} pasada(s) por página y formato; se muestra la mediana por rendimiento (entre paréntesis, todas las pasadas).`,
    'Móvil: Moto G Power emulado con red 4G lenta y CPU ×4. Escritorio: preset `desktop`. Las páginas privadas se miden con la cuenta de evaluación.',
    '',
    '| Página | Ruta | Formato | Rendimiento | Accesibilidad | Buenas prácticas | LCP | TBT | CLS |',
    '| :--- | :--- | :--- | :---: | :---: | :---: | ---: | ---: | ---: |',
    ...rows.map(
        (r) =>
            `| ${r.page} | \`${r.path}\` | ${r.form === 'mobile' ? 'Móvil' : 'Escritorio'} | ${r.perf} (${r.perfRange.join(', ')}) | ${r.a11y} | ${r.bp} | ${s(r.lcp)} | ${Math.round(r.tbt)} ms | ${r.cls.toLocaleString("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} |`
    ),
    '',
    '## Auditorías de accesibilidad que fallan',
    '',
    '| Página | Formato | Auditorías |',
    '| :--- | :--- | :--- |',
    ...rows.map((r) => `| ${r.page} | ${r.form === 'mobile' ? 'Móvil' : 'Escritorio'} | ${r.a11yFails.map((f) => '`' + f + '`').join(', ') || '—'} |`),
    '',
];
writeFileSync(join(OUT_DIR, 'RESUMEN.md'), md.join('\n'));
console.log(`\nResumen en ${join(OUT_DIR, 'RESUMEN.md')}`);
