import http from 'node:http';
import QRCode from 'qrcode';
import { config } from './config.js';
import { logger } from './logger.js';
import { runtime, requestPairing, restartBot, powerOff, powerOn } from './bot.js';
import { allCommands } from './commands/index.js';
import { formatUptime } from './commands/helpers.js';

const startedAt = Date.now();

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

function authorized(req, url) {
  if (!config.dashboardToken) return true;
  const token = url.searchParams.get('token') || req.headers['x-dashboard-token'];
  return token === config.dashboardToken;
}

async function readBody(req, limit = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new Error('corpo muito grande');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function statusPayload() {
  return {
    ok: true,
    powered: runtime.powered,
    connected: runtime.connected,
    connecting: runtime.connecting,
    me: runtime.me,
    hasQr: Boolean(runtime.qr),
    pairingCode: runtime.pairingCode,
    lastError: runtime.lastError,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    queueSize: runtime.queueSize,
    lastCommand: runtime.lastCommand,
    lastCommandAt: runtime.lastCommandAt,
    node: process.version,
  };
}

function pageHtml(tokenValue = '') {
  const tokenParam = tokenValue ? `token=${encodeURIComponent(tokenValue)}` : '';
  const commandList = allCommands()
    .map(
      (command) =>
        `<li><code>${escapeHtml(config.prefix + command.name)}</code> <span>${escapeHtml(command.description)}</span></li>`,
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(config.botName)}</title>
<style>
  :root { color-scheme: dark; --bg:#0b1020; --card:#141b31; --line:#27324f; --text:#eef2ff; --muted:#93a0bf; --accent:#6ee7b7; --warn:#fbbf24; --bad:#fb7185; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; background:radial-gradient(1200px 600px at 20% -10%,#1b2a55 0%,var(--bg) 55%); color:var(--text); min-height:100vh; }
  main { max-width:920px; margin:0 auto; padding:32px 20px 60px; }
  header { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:24px; }
  h1 { font-size:1.6rem; margin:0; letter-spacing:-0.02em; }
  .badge { display:inline-flex; align-items:center; gap:8px; padding:8px 14px; border-radius:999px; background:var(--card); border:1px solid var(--line); font-size:.85rem; }
  .dot { width:9px; height:9px; border-radius:50%; background:var(--bad); box-shadow:0 0 12px currentColor; }
  .dot.on { background:var(--accent); }
  .grid { display:grid; gap:18px; grid-template-columns:1fr; }
  @media (min-width:760px) { .grid { grid-template-columns: 340px 1fr; } }
  .card { background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.01)),var(--card); border:1px solid var(--line); border-radius:18px; padding:20px; }
  .card h2 { font-size:.95rem; text-transform:uppercase; letter-spacing:.08em; color:var(--muted); margin:0 0 14px; }
  .muted { color:var(--muted); }
  .qr-wrap { display:flex; justify-content:center; padding:12px; background:#fff; border-radius:14px; }
  .qr-wrap img { width:100%; max-width:280px; height:auto; image-rendering:pixelated; }
  .kv { display:flex; justify-content:space-between; gap:16px; padding:8px 0; border-bottom:1px dashed rgba(255,255,255,.07); font-size:.92rem; }
  .kv:last-child { border-bottom:none; }
  .kv span:first-child { color:var(--muted); }
  code { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; background:rgba(255,255,255,.07); padding:2px 7px; border-radius:6px; font-size:.88em; }
  ul { list-style:none; margin:0; padding:0; display:grid; gap:10px; max-height:420px; overflow:auto; }
  li { display:flex; gap:10px; align-items:baseline; color:var(--muted); font-size:.9rem; }
  li code { flex:0 0 auto; color:var(--text); }
  form { display:flex; gap:10px; margin-top:14px; flex-wrap:wrap; }
  input { flex:1 1 180px; background:#0c1224; color:var(--text); border:1px solid var(--line); border-radius:10px; padding:12px 14px; font-size:1rem; }
  button { background:var(--accent); color:#052e22; border:0; border-radius:10px; padding:12px 18px; font-weight:700; cursor:pointer; }
  button.danger { background:var(--bad); color:#3b0210; }
  button:disabled { opacity:.6; cursor:wait; }
  .dot.off-dot { background:#6b7280; box-shadow:none; }
  .code { font-size:1.7rem; letter-spacing:.22em; font-weight:800; margin-top:14px; color:var(--accent); }
  .error { color:var(--bad); margin-top:10px; font-size:.9rem; }
  .hint { font-size:.85rem; color:var(--muted); line-height:1.5; }
  .on { color:var(--accent); } .off { color:var(--bad); }
</style>
</head>
<body>
<main>
  <header>
    <div>
      <h1>🤖 ${escapeHtml(config.botName)}</h1>
      <div class="muted" style="margin-top:6px;font-size:.9rem">Painel do bot de figurinhas</div>
    </div>
    <div class="badge"><span class="dot ${runtime.connected && runtime.powered ? 'on' : ''} ${runtime.powered ? '' : 'off-dot'}" id="dot"></span><span id="statusText">${!runtime.powered ? 'desligado' : runtime.connected ? 'conectado' : 'desconectado'}</span></div>
  </header>

  <div class="grid">
    <section class="card" id="connectCard">
      <h2>${!runtime.powered ? 'Bot desligado' : runtime.connected ? 'Conexão' : 'Conectar WhatsApp'}</h2>
      ${
        !runtime.powered
          ? `<div class="hint">O bot está desligado: não está conectado ao WhatsApp e não responde a comandos. O painel continua no ar para você religar quando quiser.</div>
             <form id="powerForm" data-on="true"><button type="submit" id="powerBtn" style="width:100%">Ligar bot</button></form>`
          : runtime.connected
          ? `<div class="kv"><span>Conta</span><span>${escapeHtml(runtime.me || '—')}</span></div>
             <div class="kv"><span>Online há</span><span>${formatUptime((Date.now() - startedAt) / 1000)}</span></div>
             <div class="kv"><span>Fila</span><span>${runtime.queueSize}</span></div>
             <div class="hint" style="margin-top:14px">Para usar, abra a conversa <b>“Mensagens para você mesmo”</b> no WhatsApp e envie <code>${escapeHtml(config.prefix)}help</code>.</div>
             <form id="powerForm" data-on="false" style="margin-top:16px"><button type="submit" id="powerBtn" class="danger" style="width:100%">Desligar bot</button></form>`
          : `<div class="qr-wrap"><img id="qr" src="/qr.png?${tokenParam}${tokenParam ? '&' : ''}t=${Date.now()}" alt="QR code" /></div>
             <form id="qrForm" style="margin-top:12px"><button type="submit" id="qrBtn" style="width:100%">Gerar novo QR agora</button></form>
             <div class="hint" style="margin-top:10px">WhatsApp → <b>Aparelhos conectados</b> → <b>Conectar aparelho</b> e escaneie o código acima. O código expira em ~20 s; se demorar, clique em <b>Gerar novo QR agora</b> e escaneie na hora.</div>
             <div class="hint" style="margin-top:10px">Ou gere um código de pareamento:</div>
             <form id="pairForm">
               <input id="phone" inputmode="numeric" autocomplete="tel" placeholder="55DDDnumero" />
               <button type="submit" id="pairBtn">Gerar código</button>
             </form>
             <div class="code" id="pairCode">${escapeHtml(runtime.pairingCode || '')}</div>
             <div class="error" id="pairError"></div>
             <div class="hint" style="margin-top:10px">No celular: <b>Aparelhos conectados</b> → <b>Conectar com número de telefone</b> e digite o código de 8 letras.</div>
             <form id="powerForm" data-on="false" style="margin-top:16px"><button type="submit" id="powerBtn" class="danger" style="width:100%">Desligar bot</button></form>`
      }
    </section>

    <section class="card">
      <h2>Comandos</h2>
      <ul>${commandList}</ul>
      <div class="hint" style="margin-top:16px">Use <code>${escapeHtml(config.prefix)}help &lt;comando&gt;</code> para detalhes. O bot só responde às suas próprias mensagens.</div>
    </section>
  </div>

  <section class="card" style="margin-top:18px">
    <h2>Diagnóstico</h2>
    <div class="kv"><span>Status</span><span id="diagStatus">${runtime.connected ? 'conectado' : 'desconectado'}</span></div>
    <div class="kv"><span>Último erro</span><span id="diagError">${escapeHtml(runtime.lastError || '—')}</span></div>
    <div class="kv"><span>Último comando</span><span id="diagCommand">${escapeHtml(runtime.lastCommand || '—')}</span></div>
    <div class="kv"><span>Node</span><span>${process.version}</span></div>
  </section>
</main>

<script>
  const connected = ${runtime.connected ? 'true' : 'false'};
  const powered = ${runtime.powered ? 'true' : 'false'};
  const token = new URLSearchParams(location.search).get('token') || '';
  const withToken = (url) => token ? url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token) : url;
  const powerForm = document.getElementById('powerForm');
  if (powerForm) {
    powerForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('powerBtn');
      button.disabled = true;
      button.textContent = 'Aguarde...';
      try {
        await fetch(withToken('/api/power'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ on: powerForm.dataset.on === 'true' })
        });
      } finally {
        location.reload();
      }
    });
  }
  const form = document.getElementById('pairForm');
  const qrForm = document.getElementById('qrForm');
  if (qrForm) {
    qrForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('qrBtn');
      button.disabled = true;
      button.textContent = 'Gerando...';
      try {
        await fetch(withToken('/api/restart'), { method: 'POST' });
        for (let i = 0; i < 20; i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          const status = await fetch(withToken('/api/status'), { cache: 'no-store' }).then((r) => r.json());
          if (status.hasQr) {
            document.getElementById('qr').src = withToken('/qr.png?t=' + Date.now());
            break;
          }
        }
      } finally {
        button.disabled = false;
        button.textContent = 'Gerar novo QR agora';
      }
    });
  }
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('pairBtn');
      const codeEl = document.getElementById('pairCode');
      const errorEl = document.getElementById('pairError');
      button.disabled = true;
      errorEl.textContent = '';
      codeEl.textContent = '';
      try {
        const response = await fetch(withToken('/api/pair'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ phone: document.getElementById('phone').value })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'falha ao gerar código');
        codeEl.textContent = data.code;
      } catch (error) {
        errorEl.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
  }

  async function poll() {
    try {
      const response = await fetch(withToken('/api/status'), { cache: 'no-store' });
      const data = await response.json();
      const label = !data.powered ? 'desligado' : data.connected ? 'conectado' : 'desconectado';
      document.getElementById('statusText').textContent = label;
      document.getElementById('dot').classList.toggle('on', Boolean(data.powered && data.connected));
      document.getElementById('dot').classList.toggle('off-dot', !data.powered);
      document.getElementById('diagStatus').textContent = label;
      document.getElementById('diagError').textContent = data.lastError || '—';
      document.getElementById('diagCommand').textContent = data.lastCommand || '—';
      const qr = document.getElementById('qr');
      if (qr && data.hasQr) qr.src = withToken('/qr.png?t=' + Date.now());
      if (data.powered !== powered || (data.connected && !connected)) location.reload();
    } catch {}
  }
  setInterval(poll, 5000);
</script>
</body>
</html>`;
}

export function startHttpServer() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    try {
      if (url.pathname === '/health') {
        json(res, 200, { ok: true, connected: runtime.connected, uptime: Math.floor((Date.now() - startedAt) / 1000) });
        return;
      }

      if (!authorized(req, url)) {
        json(res, 401, { ok: false, error: 'token inválido' });
        return;
      }

      if (url.pathname === '/api/status') {
        json(res, 200, statusPayload());
        return;
      }

      if (url.pathname === '/commands') {
        json(res, 200, {
          commands: allCommands().map((command) => ({
            name: command.name,
            aliases: command.aliases || [],
            category: command.category,
            description: command.description,
            usage: command.usage,
          })),
        });
        return;
      }

      if (url.pathname === '/qr.png') {
        if (!runtime.qr) {
          json(res, 404, { ok: false, error: 'sem QR code no momento' });
          return;
        }
        const buffer = await QRCode.toBuffer(runtime.qr, {
          type: 'png',
          width: 320,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
        res.end(buffer);
        return;
      }

      if (url.pathname === '/api/pair' && req.method === 'POST') {
        const raw = await readBody(req);
        let phone = '';

        if ((req.headers['content-type'] || '').includes('application/json')) {
          phone = JSON.parse(raw || '{}').phone || '';
        } else {
          phone = new URLSearchParams(raw).get('phone') || '';
        }

        try {
          const code = await requestPairing(phone);
          json(res, 200, { ok: true, code });
        } catch (error) {
          json(res, 400, { ok: false, error: error.message });
        }
        return;
      }

      if (url.pathname === '/api/restart' && req.method === 'POST') {
        const result = await restartBot();
        json(res, 200, { ok: true, ...result });
        return;
      }

      if (url.pathname === '/api/power' && req.method === 'POST') {
        const raw = await readBody(req);
        let on = null;
        try {
          const parsed = raw ? JSON.parse(raw) : {};
          if (typeof parsed.on === 'boolean') on = parsed.on;
        } catch {
          // corpo inválido: tenta o formulário
        }
        if (on === null) {
          const value = new URLSearchParams(raw).get('on');
          if (value !== null) on = ['1', 'true', 'on', 'ligar'].includes(value.toLowerCase());
        }
        if (on === null) {
          json(res, 400, { ok: false, error: 'informe { "on": true|false }' });
          return;
        }

        const result = on ? await powerOn() : await powerOff();
        json(res, 200, { ok: true, ...result });
        return;
      }

      if (url.pathname === '/api/shutdown' && req.method === 'POST') {
        const result = await powerOff();
        json(res, 200, { ok: true, ...result });
        return;
      }

      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(pageHtml(url.searchParams.get('token') || ''));
        return;
      }

      json(res, 404, { ok: false, error: 'rota não encontrada' });
    } catch (error) {
      logger.error({ err: error, path: url.pathname }, 'erro no painel HTTP');
      if (!res.headersSent) json(res, 500, { ok: false, error: 'erro interno' });
      else res.end();
    }
  });

  server.listen(config.port, config.host, () => {
    logger.info(
      `painel interno em http://${config.host}:${config.port}/ | publicado em http://<ip-do-servidor>:${config.publicPort}/`,
    );
  });

  return server;
}
