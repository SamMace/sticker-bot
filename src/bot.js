import fs from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DEFAULT_CONNECTION_CONFIG,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import { config } from './config.js';
import { baileysLogger, logger } from './logger.js';
import { handleMessage } from './handler.js';
import { conversionQueue } from './lib/queue.js';

export const runtime = {
  powered: true,
  connected: false,
  connecting: false,
  qr: null,
  pairingCode: null,
  pairingRequested: false,
  me: null,
  sock: null,
  startedAt: Date.now(),
  lastError: null,
  lastCommand: null,
  lastCommandAt: null,
  reconnectAttempts: 0,
  queueSize: 0,
};

let reconnectTimer = null;
let stopped = false;

// Estado do fluxo de pareamento por código.
let pairingPhone = null;
let pairingDeferred = null;
// Cada socket recebe uma geração; handlers antigos são ignorados depois de um restart.
let generation = 0;

function updateQueueSize() {
  runtime.queueSize = conversionQueue.size;
}

const queueTimer = setInterval(updateQueueSize, 1000);
queueTimer.unref?.();

async function backupAndResetSession(reason) {
  const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
  const backup = path.join(config.sessionBackupDir, `auth-${stamp}`);

  try {
    await fs.cp(config.authDir, backup, { recursive: true });
    logger.warn({ backup, reason }, 'sessão anterior salva em backup');
  } catch (error) {
    logger.warn({ err: error }, 'não consegui fazer backup da sessão');
  }

  try {
    await fs.rm(config.authDir, { recursive: true, force: true });
    await fs.mkdir(config.authDir, { recursive: true });
  } catch (error) {
    logger.error({ err: error }, 'não consegui limpar a sessão');
  }
}

async function isRegistered() {
  try {
    const raw = await fs.readFile(path.join(config.authDir, 'creds.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.registered);
  } catch {
    return false;
  }
}

async function hasCredsFile() {
  try {
    await fs.access(path.join(config.authDir, 'creds.json'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Um pareamento por código abandonado grava creds.me + pairingCode no auth.
 * Se ainda não há sessão registrada, limpamos para o próximo QR/código sair limpo.
 */
async function resetIfUnregistered(reason) {
  if (await isRegistered()) return false;
  if (!(await hasCredsFile())) return false;
  await backupAndResetSession(reason);
  return true;
}

function settlePairing(error, code) {
  const deferred = pairingDeferred;
  pairingDeferred = null;
  if (!deferred) return;
  clearTimeout(deferred.timer);
  if (error) deferred.reject(error);
  else deferred.resolve(code);
}

async function teardownSocket() {
  generation += 1;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const previous = runtime.sock;
  runtime.sock = null;
  runtime.connected = false;
  runtime.connecting = false;
  runtime.qr = null;

  if (previous) {
    try {
      await previous.end(new Error('reconectar'));
    } catch {
      // socket já estava morto
    }
  }
}

export async function requestPairing(phoneNumber) {
  if (!runtime.powered) throw new Error('o bot está desligado; ligue-o antes de parear');
  const digits = String(phoneNumber || '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    throw new Error('número inválido: use DDI + DDD + número, só dígitos (ex.: 5511999999999)');
  }
  if (runtime.connected) throw new Error('o bot já está conectado');
  if (pairingDeferred) throw new Error('já existe um pedido de código em andamento; aguarde alguns segundos');

  await resetIfUnregistered('pairing-code');
  await teardownSocket();

  runtime.pairingCode = null;
  runtime.pairingRequested = true;
  runtime.lastError = null;
  pairingPhone = digits;

  const codePromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pairingDeferred = null;
      reject(new Error('o WhatsApp não respondeu ao pedido de código; tente novamente'));
    }, 25_000);
    timer.unref?.();
    pairingDeferred = { resolve, reject, timer };
  });

  await startBot();
  return codePromise;
}

/** Derruba a conexão atual e começa do zero, gerando um QR novo imediatamente. */
export async function restartBot() {
  if (!runtime.powered) return { restarted: false, connected: false, powered: false };
  if (runtime.connected) return { restarted: false, connected: true };

  pairingPhone = null;
  settlePairing(new Error('conexão reiniciada'));
  await teardownSocket();
  await resetIfUnregistered('restart');

  runtime.pairingCode = null;
  runtime.pairingRequested = Boolean(config.pairingNumber);
  runtime.reconnectAttempts = 0;
  runtime.lastError = null;

  void startBot();
  return { restarted: true, connected: false };
}

/** Desliga o bot (desconecta do WhatsApp) mantendo o painel no ar para religar. */
export async function powerOff() {
  if (!runtime.powered) return { powered: false };

  runtime.powered = false;
  pairingPhone = null;
  settlePairing(new Error('bot desligado'));
  await teardownSocket();

  runtime.pairingCode = null;
  runtime.pairingRequested = false;
  runtime.me = null;
  runtime.lastError = null;
  logger.info('bot desligado pelo painel');

  return { powered: false };
}

/** Religa o bot após um desligamento pelo painel. */
export async function powerOn() {
  if (runtime.powered) return { powered: true, connected: runtime.connected };

  runtime.powered = true;
  stopped = false;
  runtime.reconnectAttempts = 0;
  runtime.lastError = null;
  runtime.pairingRequested = Boolean(config.pairingNumber);
  void startBot();
  logger.info('bot ligado pelo painel');

  return { powered: true, connected: false };
}

export async function startBot() {
  if (stopped || !runtime.powered || runtime.connecting) return;
  runtime.connecting = true;
  const gen = generation;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(config.authDir);
    if (gen !== generation) return;

    let version = DEFAULT_CONNECTION_CONFIG.version;
    try {
      const latest = await fetchLatestBaileysVersion();
      if (latest?.version) version = latest.version;
    } catch (error) {
      logger.warn({ err: error }, 'não consegui consultar a versão do WhatsApp; usando a padrão');
    }

    const sock = makeWASocket({
      version,
      auth: state,
      logger: baileysLogger,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      emitOwnEvents: false,
      generateHighQualityLinkPreview: false,
      getMessage: async () => undefined,
    });

    runtime.sock = sock;
    runtime.lastError = null;

    sock.ev.on('creds.update', saveCreds);

    // Pedido explícito de código: feito logo após criar o socket, como manda o Baileys.
    if (pairingPhone && !state.creds.registered) {
      const phone = pairingPhone;
      pairingPhone = null;
      try {
        const code = await sock.requestPairingCode(phone);
        runtime.pairingCode = code;
        runtime.pairingRequested = true;
        logger.info({ phone: `${phone.slice(0, 4)}***${phone.slice(-2)}` }, 'código de pareamento gerado');
        settlePairing(null, code);
      } catch (error) {
        runtime.lastError = error.message;
        logger.warn({ err: error }, 'falha ao gerar código de pareamento');
        settlePairing(error);
      }
    }

    sock.ev.on('connection.update', async (update) => {
      if (gen !== generation) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        runtime.qr = qr;
        runtime.connected = false;
        logger.info(
          `QR code disponível. Abra http://<ip-do-servidor>:${config.publicPort}/ para escanear.`,
        );

        if (config.pairingNumber && !runtime.pairingRequested && !pairingDeferred && !state.creds.registered) {
          try {
            const code = await sock.requestPairingCode(config.pairingNumber);
            runtime.pairingCode = code;
            runtime.pairingRequested = true;
            logger.info('código de pareamento automático gerado');
          } catch (error) {
            runtime.lastError = error.message;
            logger.warn({ err: error }, 'falha ao gerar código de pareamento automático');
          }
        }
      }

      if (connection === 'open') {
        runtime.connected = true;
        runtime.connecting = false;
        runtime.qr = null;
        runtime.pairingCode = null;
        runtime.reconnectAttempts = 0;
        runtime.me = state.creds.me?.id || sock.user?.id || null;
        runtime.lastError = null;
        logger.info({ me: runtime.me }, 'WhatsApp conectado');
      }

      if (connection === 'close') {
        if (gen !== generation) return;
        runtime.connected = false;
        runtime.connecting = false;
        runtime.sock = null;

        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const reason = lastDisconnect?.error?.message || 'desconhecido';
        runtime.lastError = reason;

        logger.warn({ statusCode, reason }, 'conexão encerrada');

        if (statusCode === DisconnectReason.loggedOut) {
          await backupAndResetSession('loggedOut');
          logger.error('dispositivo desconectado. A sessão foi reiniciada; escaneie o QR novamente.');
          process.exit(1);
        }

        if (stopped || !runtime.powered) return;
        if (reconnectTimer) return;

        const delay = Math.min(30_000, 3_000 * 2 ** Math.min(runtime.reconnectAttempts, 4));
        runtime.reconnectAttempts += 1;
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          void startBot();
        }, delay);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (gen !== generation) return;
      if (type !== 'notify') return;
      for (const message of messages) {
        await handleMessage(sock, message, runtime);
      }
    });
  } catch (error) {
    if (gen !== generation) return;
    runtime.connecting = false;
    runtime.lastError = error.message;
    logger.error({ err: error }, 'falha ao iniciar o bot');

    if (!stopped && runtime.powered && !reconnectTimer) {
      const delay = Math.min(30_000, 3_000 * 2 ** Math.min(runtime.reconnectAttempts, 4));
      runtime.reconnectAttempts += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void startBot();
      }, delay);
    }
  } finally {
    runtime.connecting = false;
  }
}

export async function stopBot() {
  stopped = true;
  generation += 1;
  settlePairing(new Error('bot encerrado'));
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  try {
    await runtime.sock?.end(undefined);
  } catch {
    // ignore
  }
  runtime.sock = null;
  runtime.connected = false;
}

updateQueueSize();
