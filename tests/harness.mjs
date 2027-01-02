// Test harness: serves a TEST BUILD from memory (the /*TEST*/ marker becomes window.__t)
// together with a tiny local MQTT-over-WebSocket broker, so tests never use public brokers.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MCP_PW = '/usr/local/lib/node_modules/@playwright/mcp/node_modules/playwright/index.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || (fs.existsSync(MCP_PW) ? MCP_PW : 'playwright'));
const EXE = process.env.CHROMIUM || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream' };

// TEST BUILD (served from memory only): every module-level name becomes visible to window.__t,
// the /*TEST*/ marker in main.js installs it, 3D drawing is off and MQTT points at the local broker.
const modules = () => fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => f.endsWith('.js') && f !== 'main.js' && f !== 'core/shared.js');
const exportedNames = src => [...src.matchAll(/^export (?:async )?(?:let |const |function |class )([^=;({\n]+)/gm)].flatMap(m => m[1].split(',').map(x => x.trim()));

function testBuild(file, src, port, api) {
    if (api && file === '/src/net/server/config.js') src = src.replace("SERVER_URL = ''", `SERVER_URL = 'http://127.0.0.1:${port}'`);
    if (file === '/src/net/mqtt.js' || file === '/src/net/transport.js') src = src.replace(/MQTT_BROKERS = \[[^\]]*\]/, `MQTT_BROKERS = ['ws://127.0.0.1:${port}/mqtt']`);
    if (file === '/src/core/shared.js') return src;
    if (file !== '/src/main.js') {
        const names = [...src.matchAll(/^export let ([^;]+);/gm)].flatMap(m => m[1].split(',').map(x => x.split('=')[0].trim()));
        return src + `\nexport function __set(n, v) { ${names.map(n => `if (n === '${n}') ${n} = v;`).join(' ')} }\n`;
    }
    if (!src.includes('/*TEST*/')) throw new Error('missing /*TEST*/ marker');
    const list = modules(), imports = list.map((f, i) => `import * as __m${i} from './${f}';\n`).join('') + "import { G as __shared } from './core/shared.js';\n";
    const hook = `for (const m of [${list.map((f, i) => '__m' + i)}]) for (const k of Object.keys(m)) if (k !== '__set' && !/^setup\\d+$/.test(k)) try { Object.defineProperty(window, k, { configurable: true, get: () => m[k], set: v => m.__set(k, v) }); } catch (e) {}
        for (const k of Object.keys(__shared)) Object.defineProperty(window, k, { configurable: true, get: () => __shared[k], set: v => { __shared[k] = v; } });
        for (const [k, get] of Object.entries({ ${exportedNames(src).concat(['step', 'loop']).filter((v, i, a) => a.indexOf(v) === i && !/^setup/.test(v)).map(n => `${n}: () => ${n}`).join(', ')} })) if (!(k in window)) Object.defineProperty(window, k, { configurable: true, get });
        window.__t = s => (0, eval)(s); renderer.render = () => {};`;
    return imports + src.replace('/*TEST*/', () => hook);
}

function frame(data, first = 0x82) {
    const n = data.length;
    const head = n < 126 ? Buffer.from([first, n]) : n < 65536 ? Buffer.from([first, 126, n >> 8, n & 255]) : null;
    if (head) return Buffer.concat([head, data]);
    const h = Buffer.alloc(10); h[0] = first; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return Buffer.concat([h, data]);
}
const matches = (filter, topic) => {
    const f = filter.split('/'), t = topic.split('/');
    for (let i = 0; i < f.length; i++) { if (f[i] === '#') return true; if (i >= t.length || (f[i] !== '+' && f[i] !== t[i])) return false; }
    return f.length === t.length;
};

// `api` (optional) runs the real server code over the in-memory runtime (tests/server/fake.mjs).
export async function startServer({ api } = {}) {
    const clients = new Set(), published = [];
    const server = http.createServer((req, res) => {
        if (api && req.url.startsWith('/v1/')) return api.http(req, res);
        let file = decodeURIComponent(req.url.split('?')[0]); if (file === '/') file = '/index.html';
        const full = path.join(ROOT, path.normalize(file));
        if (!full.startsWith(ROOT) || !fs.existsSync(full)) { res.writeHead(404); return res.end(); }
        let body = fs.readFileSync(full);
        // the test build uses eval and a local broker, which the page's security policy forbids
        if (file === '/index.html') body = body.toString('utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
        if (file.startsWith('/src/') && file.endsWith('.js')) body = testBuild(file, body.toString('utf8'), server.address().port, api);
        res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream' }); res.end(body);
    });
    server.on('upgrade', (req, socket) => {
        const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
        const mine = api && req.url.startsWith('/v1/socket');
        socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n${mine ? '' : 'Sec-WebSocket-Protocol: mqtt\r\n'}\r\n`);
        const c = { socket, filters: [] }; clients.add(c);
        if (mine) c.text = api.socket(req.url, text => socket.writable && socket.write(frame(Buffer.from(text), 0x81)), () => socket.end());
        let buf = Buffer.alloc(0);
        const gone = () => clients.delete(c);
        socket.on('error', gone); socket.on('close', gone);
        socket.on('data', d => {
            buf = Buffer.concat([buf, d]);
            for (;;) {
                if (buf.length < 2) return;
                let len = buf[1] & 127, off = 2;
                if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
                else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
                if (buf.length < off + 4 + len) return;
                const mask = buf.subarray(off, off + 4), data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
                for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
                const opcode = buf[0] & 15; buf = buf.subarray(off + 4 + len);
                if (opcode === 8) { socket.end(); return gone(); }
                if (opcode === 2) mqtt(c, data);
                if (opcode === 1 && mine) c.text(data.toString('utf8'));
            }
        });
    });
    function mqtt(c, p) {
        const type = p[0] >> 4; let i = 1, len = 0, mult = 1;
        for (;;) { const d = p[i++]; len += (d & 127) * mult; mult *= 128; if (!(d & 128)) break; }
        if (type === 1) c.socket.write(frame(Buffer.from([0x20, 2, 0, 0])));
        else if (type === 8) { const n = p.readUInt16BE(i + 2); c.filters.push(p.toString('utf8', i + 4, i + 4 + n)); c.socket.write(frame(Buffer.from([0x90, 3, p[i], p[i + 1], 0]))); }
        else if (type === 12) c.socket.write(frame(Buffer.from([0xd0, 0])));
        else if (type === 3) {
            const n = p.readUInt16BE(i), topic = p.toString('utf8', i + 2, i + 2 + n);
            published.push({ t: Date.now(), topic });
            for (const o of clients) if (o.filters.some(f => matches(f, topic))) o.socket.write(frame(p));
        }
    }
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    return {
        url: `http://127.0.0.1:${server.address().port}/index.html`, published,
        close() { for (const c of clients) c.socket.destroy(); server.closeAllConnections(); server.close(); }
    };
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// One browser process per player: headless WebGL fails after several contexts in one process.
export async function openPlayer(srv, { width = 667, height = 375, init, storage = { 'arena-quality': '0' } } = {}) {
    const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, storage);
    if (init) await context.addInitScript(init);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e.stack || e)));
    page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
    await page.goto(srv.url, { timeout: 120000 });
    const P = {
        browser, context, page, errors,
        t: expr => page.evaluate(s => window.__t(s), expr),
        until: async (expr, timeout = 30000) => { await page.waitForFunction(s => window.__t && window.__t(s), expr, { timeout, polling: 100 }); },
        click: sel => page.evaluate(s => document.querySelector(s).click(), sel),
        close: () => browser.close()
    };
    return P;
}

export async function goOnline(P) { await P.click('#btn-online'); await P.until('!!net.api', 60000); }
export async function createRoom(P, mode) {
    await goOnline(P); await P.click(`[data-homemode="${mode}"]`); await P.click('#net-code-btn'); await P.click('#net-create');
    await P.until('!!net.roster && net.roster.order.includes(net.me)'); return P.t('net.code');
}
export async function joinRoom(P, code) {
    await goOnline(P); await P.click('#net-code-btn'); await P.page.fill('#net-code', code); await P.click('#net-join');
    await P.until('!!net.roster && net.roster.order.includes(net.me)');
}
export async function room(srv, mode, n) {
    const ps = [];
    for (let i = 0; i < n; i++) ps.push(await openPlayer(srv));
    const code = await createRoom(ps[0], mode);
    for (const p of ps.slice(1)) await joinRoom(p, code);
    await ps[0].until(`net.roster.order.length === ${n} && net.roster.slots.filter(Boolean).length === ${n}`);
    return ps;
}
export async function startMatch(ps) {
    await ps[0].click('#net-start');
    for (const p of ps) await p.until('net.live && phase === "fight"', 60000);
    for (const p of ps) await p.until('[...voice.pcs.keys()].every(id => dc.open(id))', 30000).catch(() => {});
}
export const kill = P => P.t('(() => { player.hp = 0; player.die(null); })()');
export const closeAll = ps => Promise.all(ps.map(p => p.close().catch(() => {})));
