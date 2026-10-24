import { jidNormalizedUser } from '@whiskeysockets/baileys';
import { config } from './config.js';
import { logger } from './logger.js';
import { findCommand } from './commands/index.js';
import { UserError } from './commands/helpers.js';
import { getSettings } from './lib/settings.js';
import { getText, resolveMedia, unwrapMessage } from './lib/media.js';
import { conversionQueue } from './lib/queue.js';

const sentIds = new Set();
const sentOrder = [];

function rememberSent(id) {
  if (!id) return;
  sentIds.add(id);
  sentOrder.push(id);
  while (sentOrder.length > 500) {
    const oldest = sentOrder.shift();
    sentIds.delete(oldest);
  }
}

function selfIds(sock) {
  return new Set(
    [sock.user?.id, sock.user?.lid, sock.user?.phoneNumber]
      .filter(Boolean)
      .map((id) => jidNormalizedUser(id)),
  );
}

export async function handleMessage(sock, msg, runtime) {
  try {
    if (!msg?.message) return;

    const chatJid = msg.key?.remoteJid;
    if (!chatJid) return;
    if (chatJid === 'status@broadcast' || chatJid.endsWith('@newsletter') || chatJid.endsWith('@broadcast')) {
      return;
    }
    if (msg.key?.id && sentIds.has(msg.key.id)) return;
    if (!msg.key?.fromMe) return;

    const content = unwrapMessage(msg.message);
    if (!content) return;

    const me = selfIds(sock);
    const chatIds = [chatJid, msg.key.remoteJidAlt]
      .filter(Boolean)
      .map((id) => jidNormalizedUser(id));
    const isSelfChat = chatIds.some((id) => me.has(id));

    if (!isSelfChat && !config.allowAllChats) return;

    const timestamp = Number(msg.messageTimestamp || 0) * 1000;
    if (timestamp && Date.now() - timestamp > 120_000) return;

    const text = getText(content).trim();
    const settings = getSettings();
    const receivedAt = Date.now();

    const reply = async (payload, options = {}) => {
      const sent = await sock.sendMessage(chatJid, payload, { quoted: msg, ...options });
      rememberSent(sent?.key?.id);
      return sent;
    };

    const replyText = (value) => reply({ text: value });

    const ctx = {
      sock,
      msg,
      content,
      text,
      args: '',
      command: null,
      chatJid,
      senderJid: msg.key.participant || msg.key.participantAlt || chatJid,
      isSelfChat,
      settings,
      runtime,
      receivedAt,
      reply,
      replyText,
    };

    const media = resolveMedia(msg, content);
    ctx.media = media;

    if (!text.startsWith(config.prefix)) {
      if (settings.autoSticker && media && media.kind !== 'sticker') {
        ctx.args = '';
        await conversionQueue.add(() => findCommand('s').run(ctx));
        runtime.lastCommand = 'autosticker';
      }
      return;
    }

    const body = text.slice(config.prefix.length).trim();
    if (!body) return;

    const [rawName, ...rest] = body.split(/\s+/);
    const command = findCommand(rawName);

    if (!command) {
      if (isSelfChat) {
        await replyText(`🤔 Não conheço *${config.prefix}${rawName}*. Manda *${config.prefix}help* para ver os comandos.`);
      }
      return;
    }

    ctx.command = command;
    ctx.args = rest.join(' ');

    logger.info({ command: command.name, chat: chatJid, self: isSelfChat }, 'comando recebido');
    runtime.lastCommand = command.name;
    runtime.lastCommandAt = new Date().toISOString();

    await conversionQueue.add(() => command.run(ctx));
  } catch (error) {
    logger.error({ err: error, msgId: msg?.key?.id }, 'falha ao processar mensagem');

    const chatJid = msg?.key?.remoteJid;
    if (!chatJid) return;

    try {
      const message =
        error instanceof UserError
          ? `⚠️ ${error.message}`
          : '❌ Deu erro ao processar. Veja os logs do bot para mais detalhes.';
      await sock.sendMessage(chatJid, { text: message }, { quoted: msg });
    } catch {
      // Se nem a mensagem de erro sair, não há mais o que fazer.
    }
  }
}
