#!/usr/bin/env node
/**
 * Comprobación automática de la interfaz en móvil (Hito 4).
 *
 * Abre la aplicación en Chrome headless (protocolo DevTools, sin dependencias)
 * a varios anchos de móvil y tableta, sin sesión y con la cuenta de evaluación,
 * y comprueba en cada página:
 *
 *   ERRORES (el comando termina con código 1)
 *   - La página es más ancha que la pantalla (aparece scroll horizontal).
 *   - Algún elemento visible se sale por la derecha de la pantalla.
 *   - Alguna casilla de formulario tiene letra de menos de 16 px
 *     (iOS Safari hace zoom al tocarla).
 *
 *   AVISOS (solo informativos)
 *   - Botones o enlaces de menos de 44 px de alto (zona táctil pequeña).
 *   - Zonas táctiles ampliadas con tap-area que pisan otro control (Hito 5).
 *
 * SOLO LECTURA: navega con GET y únicamente envía el formulario de inicio de
 * sesión. No pulsa botones ni modifica datos.
 *
 * Las páginas con identificador (/services/[id], /exchanges/[id]...) se descubren
 * siguiendo enlaces, así que funciona con cualquier base de datos.
 *
 * Uso (con la app en marcha, `npm run dev` o `npm start`):
 *   npm run check:mobile
 *   BASE_URL=http://localhost:3457 npm run check:mobile
 *   WIDTHS=360,390 VERBOSE=1 npm run check:mobile
 *
 * Variables: BASE_URL, WIDTHS, CHECK_EMAIL, CHECK_PASSWORD, CHROME_BIN, VERBOSE,
 * SETTLE_MS (espera tras cargar cada página; súbela con `next dev`, que compila al vuelo).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const WIDTHS = (process.env.WIDTHS || '320,360,390,768').split(',').map(Number);
const EMAIL = process.env.CHECK_EMAIL || 'admin@gmail.com';
const PASSWORD = process.env.CHECK_PASSWORD || '123456';
const CHROME_BIN = process.env.CHROME_BIN || 'google-chrome';
const VERBOSE = Boolean(process.env.VERBOSE);
const DESKTOP_BREAKPOINT = 1024; // a partir de aquí la interfaz es la de escritorio
const PORT = 9300 + Math.floor(Math.random() * 500);
const SETTLE_MS = Number(process.env.SETTLE_MS || 1200);

const PUBLIC_ROUTES = ['/', '/?tab=requests', '/?tab=workshops', '/login', '/impact', '/privacy', '/terms', '/cookies', '/verify'];
const PRIVATE_ROUTES = [
    '/',
    '/exchanges',
    '/profile',
    '/services/new',
    '/help-requests/new',
    '/workshops/new',
    '/admin/disputes',
    '/admin/reports',
    '/admin/audit',
];
// Rutas con identificador: se visita la primera que aparezca de cada patrón
const DYNAMIC_PATTERNS = [
    /^\/services\/[\w-]{36}$/,
    /^\/services\/[\w-]{36}\/edit$/,
    /^\/help-requests\/[\w-]{36}$/,
    /^\/workshops\/[\w-]{36}$/,
    /^\/exchanges\/[\w-]{36}$/,
    /^\/users\/[\w-]{36}$/,
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Chrome y protocolo DevTools ----------
const profileDir = mkdtempSync(join(tmpdir(), 'check-mobile-'));
const chrome = spawn(
    CHROME_BIN,
    [
        '--headless=new',
        `--remote-debugging-port=${PORT}`,
        `--user-data-dir=${profileDir}`,
        '--no-first-run',
        '--disable-gpu',
        '--hide-scrollbars',
        'about:blank',
    ],
    { stdio: 'ignore' }
);
chrome.on('error', () => {
    console.error(`❌ No se ha podido arrancar Chrome («${CHROME_BIN}»). Indica la ruta con CHROME_BIN.`);
    process.exit(2);
});

function cleanup() {
    try {
        chrome.kill();
    } catch {
        /* ya cerrado */
    }
    try {
        rmSync(profileDir, { recursive: true, force: true });
    } catch {
        /* sin importancia */
    }
}

let wsUrl;
for (let i = 0; i < 75 && !wsUrl; i++) {
    try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
    } catch {
        /* Chrome arrancando */
    }
    if (!wsUrl) await sleep(200);
}
if (!wsUrl) {
    console.error('❌ Chrome no responde.');
    cleanup();
    process.exit(2);
}

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
    } else if (msg.method) {
        events.push(msg);
    }
});
const send = (method, params = {}) =>
    new Promise((resolve) => {
        const id = ++seq;
        pending.set(id, resolve);
        ws.send(JSON.stringify({ id, method, params }));
    });
const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'Error en la página');
    return r.result?.result?.value;
};

await send('Page.enable'); // necesario para recibir Page.loadEventFired
await send('Runtime.enable');

async function setWidth(width) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
}

async function goto(path) {
    events.length = 0;
    await send('Page.navigate', { url: BASE_URL + path });
    for (let i = 0; i < 300 && !events.some((e) => e.method === 'Page.loadEventFired'); i++) await sleep(100);
    // Margen para la hidratación y el contenido en streaming. No se espera a que
    // la red quede en reposo: con sesión, la campana consulta avisos periódicamente.
    await evaluate(`new Promise((resolve) => {
        const done = () => setTimeout(() => resolve(true), ${SETTLE_MS});
        if (document.readyState === 'complete') done(); else addEventListener('load', done, { once: true });
    })`);
    return evaluate('location.pathname + location.search');
}

// ---------- Comprobaciones dentro de la página ----------
const CHECK_SCRIPT = `(() => {
    const vw = document.documentElement.clientWidth;
    const mobileUi = window.innerWidth < ${DESKTOP_BREAKPOINT};
    const describe = (el) => {
        const tag = el.tagName.toLowerCase();
        const text = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('name') || '')
            .replace(/\\s+/g, ' ').trim().slice(0, 40);
        return text ? tag + ' «' + text + '»' : tag + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 3).join('.') : '');
    };
    const isVisible = (el) => {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        // Ocultos visualmente para lectores de pantalla (sr-only: 1 × 1 px)
        return r.width > 1 && r.height > 1;
    };
    // Dentro de un contenedor con scroll horizontal, salirse es intencionado
    const inScroller = (el) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            const ox = getComputedStyle(p).overflowX;
            if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth) return true;
        }
        return false;
    };
    const inClosedPopover = (el) => Boolean(el.closest('[popover]:not(:popover-open)'));
    // Contenido de un <details> cerrado (salvo su <summary>): no se ve, pero Chrome
    // puede seguir dándole caja y parecería que se solapa con lo que hay debajo.
    const inClosedDetails = (el) => {
        const d = el.closest('details:not([open])');
        return Boolean(d) && el.closest('summary')?.parentElement !== d;
    };

    const errors = [];
    const warnings = [];

    const docWidth = document.documentElement.scrollWidth;
    if (docWidth > vw + 1) errors.push('La página mide ' + docWidth + ' px de ancho (pantalla: ' + vw + ' px)');

    const seen = new Set();
    for (const el of document.body.querySelectorAll('*')) {
        if (!isVisible(el) || inClosedPopover(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.right > vw + 1 && !inScroller(el)) {
            // Informar solo del elemento más externo que se sale
            let outer = el;
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                if (p.getBoundingClientRect().right > vw + 1) outer = p; else break;
            }
            if (!seen.has(outer)) {
                seen.add(outer);
                errors.push('Se sale por la derecha (' + Math.round(r.right - vw) + ' px): ' + describe(outer));
            }
        }
    }

    if (mobileUi) {
        for (const el of document.querySelectorAll('input, select, textarea')) {
            if (!isVisible(el) || ['checkbox', 'radio', 'range', 'hidden'].includes(el.type)) continue;
            const fs = parseFloat(getComputedStyle(el).fontSize);
            if (fs < 16) errors.push('Casilla con letra de ' + fs + ' px (iOS hará zoom): ' + describe(el));
        }
        for (const el of document.querySelectorAll('button, a[href], [role=button], summary')) {
            if (!isVisible(el) || inClosedPopover(el)) continue;
            // Enlaces dentro de un párrafo de texto: se excluyen (WCAG 2.5.8, excepción «en línea»)
            if (el.tagName === 'A' && el.closest('p, li') && getComputedStyle(el).display === 'inline') continue;
            let r = el.getBoundingClientRect();
            // Zona táctil ampliada con ::after (utilidad tap-area)
            const after = getComputedStyle(el, '::after');
            const hasAfter = after.content !== 'none' && after.position === 'absolute';
            // Enlace «estirado» (el elemento no está posicionado): su ::after cubre
            // el antecesor posicionado, p. ej. la tarjeta entera (Hito 5, M-06)
            if (hasAfter && getComputedStyle(el).position === 'static') {
                let p = el.parentElement;
                while (p && p !== document.body && getComputedStyle(p).position === 'static') p = p.parentElement;
                if (p) r = p.getBoundingClientRect();
            }
            const extra = hasAfter
                ? -(parseFloat(after.top) || 0) - (parseFloat(after.bottom) || 0)
                : 0;
            if (r.height + extra < 43.5) warnings.push('Zona táctil de ' + Math.round(r.height) + ' px de alto: ' + describe(el));
        }
        // Zonas táctiles ampliadas (tap-area) que pisan otro control: el toque
        // puede activar el que no es (WCAG 2.5.8; Lighthouse «target-size»)
        // Las capas fijas (barra inferior, cabecera pegajosa) se superponen al
        // contenido según el desplazamiento: no son un solape real de diseño.
        const inFixedLayer = (el) => {
            for (let p = el; p && p !== document.body; p = p.parentElement) {
                const pos = getComputedStyle(p).position;
                if (pos === 'fixed' || pos === 'sticky') return true;
            }
            return false;
        };
        const targets = [...document.querySelectorAll('button, a[href], [role=button], summary, input, select, textarea')]
            .filter((el) => isVisible(el) && !inClosedPopover(el) && !inClosedDetails(el) && !inFixedLayer(el));
        for (const el of targets) {
            const after = getComputedStyle(el, '::after');
            if (after.content === 'none' || after.position !== 'absolute') continue;
            // Los enlaces «estirados» cubren la tarjeta a propósito; lo que debe
            // seguir pulsándose aparte va por encima con z-index (no es un solape)
            if (getComputedStyle(el).position === 'static') continue;
            const r = el.getBoundingClientRect();
            const zone = {
                top: r.top + (parseFloat(after.top) || 0),
                bottom: r.bottom - (parseFloat(after.bottom) || 0),
                left: r.left + (parseFloat(after.left) || 0),
                right: r.right - (parseFloat(after.right) || 0),
            };
            for (const other of targets) {
                if (other === el || el.contains(other) || other.contains(el)) continue;
                const o = other.getBoundingClientRect();
                const overlapX = Math.min(zone.right, o.right) - Math.max(zone.left, o.left);
                const overlapY = Math.min(zone.bottom, o.bottom) - Math.max(zone.top, o.top);
                if (overlapX > 1 && overlapY > 1) {
                    warnings.push('Zona táctil ampliada de ' + describe(el) + ' pisa ' + describe(other));
                    break;
                }
            }
        }
    }
    const links = [...document.querySelectorAll('a[href^="/"]')].map((a) => new URL(a.href).pathname);
    return { errors, warnings, links };
})()`;

// ---------- Recorrido ----------
async function login() {
    await goto('/login');
    await evaluate(`(() => {
        const email = document.querySelector('input[name=email]');
        const form = email.form;
        const set = (el, v) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
            el.dispatchEvent(new Event('input', { bubbles: true }));
        };
        set(email, ${JSON.stringify(EMAIL)});
        set(form.querySelector('input[name=password]'), ${JSON.stringify(PASSWORD)});
        form.requestSubmit();
        return true;
    })()`);
    for (let i = 0; i < 60; i++) {
        await sleep(500);
        const path = await evaluate('location.pathname');
        if (path !== '/login') return true;
    }
    return false;
}

const results = []; // { phase, width, path, errors, warnings }

async function visitAll(phase, routes) {
    const dynamicFound = new Map();
    const queue = [...routes];
    const visited = new Set();
    // Descubrir rutas con identificador a anchura de móvil
    await setWidth(WIDTHS[0]);
    while (queue.length) {
        const path = queue.shift();
        if (visited.has(path)) continue;
        visited.add(path);
        const landed = await goto(path);
        if (landed.startsWith('/login') && path !== '/login') continue; // sin permiso
        const { links } = await evaluate(CHECK_SCRIPT);
        for (const link of links) {
            const pattern = DYNAMIC_PATTERNS.find((re) => re.test(link));
            if (pattern && !dynamicFound.has(pattern)) {
                dynamicFound.set(pattern, link);
                queue.push(link);
            }
        }
    }
    const pages = [...visited];
    for (const width of WIDTHS) {
        await setWidth(width);
        for (const path of pages) {
            const landed = await goto(path);
            if (landed.startsWith('/login') && path !== '/login') continue;
            const { errors, warnings } = await evaluate(CHECK_SCRIPT);
            results.push({ phase, width, path, errors, warnings });
            const mark = errors.length ? '❌' : '✅';
            console.log(`${mark} ${String(width).padStart(4)} px  ${phase.padEnd(9)} ${path}` +
                (errors.length ? `  (${errors.length} errores)` : '') +
                (warnings.length ? `  ${warnings.length} avisos` : ''));
            for (const e of errors) console.log(`        · ${e}`);
            if (VERBOSE) for (const w of warnings) console.log(`        ⚠ ${w}`);
        }
    }
    return pages.length;
}

let exitCode = 0;
try {
    const health = await fetch(BASE_URL + '/').catch(() => null);
    if (!health?.ok) {
        throw new Error(`La aplicación no responde en ${BASE_URL}. Arráncala con «npm run dev» o «npm start».`);
    }
    console.log(`Comprobación móvil de ${BASE_URL} a ${WIDTHS.join(', ')} px\n`);

    const publicCount = await visitAll('público', PUBLIC_ROUTES);
    let privateCount = 0;
    if (await login()) {
        privateCount = await visitAll('con sesión', PRIVATE_ROUTES);
    } else {
        console.log(`\n⚠️  No se ha podido iniciar sesión con ${EMAIL}: se omiten las páginas privadas.`);
    }

    const totalErrors = results.reduce((n, r) => n + r.errors.length, 0);
    const warnCount = new Map();
    for (const r of results) for (const w of r.warnings) warnCount.set(w, (warnCount.get(w) ?? 0) + 1);

    console.log(`\nPáginas: ${publicCount} públicas y ${privateCount} con sesión, a ${WIDTHS.length} anchos (${results.length} comprobaciones).`);
    if (warnCount.size) {
        console.log(`Avisos de zona táctil pequeña: ${warnCount.size} distintos${VERBOSE ? '' : ' (VERBOSE=1 para verlos)'}.`);
    }
    if (totalErrors) {
        console.log(`\n❌ ${totalErrors} errores de maquetación en móvil.`);
        exitCode = 1;
    } else {
        console.log('\n✅ Sin errores: ninguna página se sale de la pantalla y ninguna casilla provoca zoom en iOS.');
    }
} catch (error) {
    console.error(`❌ ${error.message}`);
    exitCode = 2;
} finally {
    ws.close();
    cleanup();
}
process.exit(exitCode);
