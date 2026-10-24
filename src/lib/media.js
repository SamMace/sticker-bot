import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { config } from '../config.js';
import { logger } from '../logger.js';

export function unwrapMessage(message) {
  let content = message;
  for (let depth = 0; depth < 6 && content; depth += 1) {
    if (content.ephemeralMessage?.message) content = content.ephemeralMessage.message;
    else if (content.viewOnceMessage?.message) content = content.viewOnceMessage.message;
    else if (content.viewOnceMessageV2?.message) content = content.viewOnceMessageV2.message;
    else if (content.viewOnceMessageV2Extension?.message) content = content.viewOnceMessageV2Extension.message;
    else if (content.documentWithCaptionMessage?.message) content = content.documentWithCaptionMessage.message;
    else if (content.editedMessage?.message) content = content.editedMessage.message;
    else break;
  }
  return content;
}

export function getText(content) {
  if (!content) return '';
  return (
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    content.buttonsResponseMessage?.selectedDisplayText ||
    content.listResponseMessage?.title ||
    ''
  );
}

export function mediaKind(content) {
  if (!content) return null;
  if (content.imageMessage) return 'image';
  if (content.videoMessage) return 'video';
  if (content.stickerMessage) return 'sticker';
  if (content.documentMessage) {
    const mimetype = content.documentMessage.mimetype || '';
    if (mimetype.startsWith('image/')) return 'image';
    if (mimetype.startsWith('video/')) return 'video';
  }
  return null;
}

export function findContextInfo(content) {
  if (!content) return null;
  return (
    content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo ||
    content.stickerMessage?.contextInfo ||
    content.documentMessage?.contextInfo ||
    content.audioMessage?.contextInfo ||
    null
  );
}

export function buildQuotedMessage(msg, content) {
  const context = findContextInfo(content);
  if (!context?.quotedMessage) return null;

  return {
    key: {
      remoteJid: msg.key.remoteJid,
      fromMe: Boolean(msg.key.fromMe),
      id: context.stanzaId,
      participant: context.participant || undefined,
    },
    message: unwrapMessage(context.quotedMessage),
    messageTimestamp: msg.messageTimestamp,
  };
}

export function resolveMedia(msg, content) {
  const kind = mediaKind(content);
  if (kind) {
    return { message: msg, content, kind, quoted: false };
  }

  const quoted = buildQuotedMessage(msg, content);
  if (!quoted) return null;

  const quotedContent = unwrapMessage(quoted.message);
  const quotedKind = mediaKind(quotedContent);
  if (!quotedKind) return null;

  return { message: quoted, content: quotedContent, kind: quotedKind, quoted: true };
}

export async function downloadMedia(sock, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('tempo esgotado ao baixar a mídia')), 90_000);
    timer.unref?.();
  });

  let buffer;
  try {
    buffer = await Promise.race([
      downloadMediaMessage(message, 'buffer', {}, {
        logger: logger.child({ module: 'download' }),
        reuploadRequest: sock.updateMediaMessage,
      }),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }

  if (!buffer || buffer.length === 0) {
    throw new Error('mídia vazia');
  }

  const limit = config.maxMediaMB * 1024 * 1024;
  if (buffer.length > limit) {
    throw new Error(`arquivo muito grande (máx. ${config.maxMediaMB} MB)`);
  }

  return buffer;
}

export function mediaExtension(content, buffer) {
  const mimetype = content?.imageMessage?.mimetype || content?.videoMessage?.mimetype || content?.stickerMessage?.mimetype || content?.documentMessage?.mimetype;
  if (mimetype) {
    if (mimetype.includes('webp')) return 'webp';
    if (mimetype.includes('gif')) return 'gif';
    if (mimetype.includes('png')) return 'png';
    if (mimetype.includes('jpeg') || mimetype.includes('jpg')) return 'jpg';
    if (mimetype.includes('mp4')) return 'mp4';
    if (mimetype.includes('quicktime')) return 'mov';
    if (mimetype.includes('webm')) return 'webm';
  }

  if (buffer && buffer.length >= 12) {
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    if (buffer.toString('ascii', 0, 3) === 'GIF') return 'gif';
    if (buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG') return 'png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg';
    if (buffer.toString('ascii', 4, 8) === 'ftyp') return 'mp4';
  }

  return 'bin';
}

export async function fetchUrlBuffer(url, { maxBytes = config.maxMediaMB * 1024 * 1024 } = {}) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('URL inválida');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('apenas URLs http/https são aceitas');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(parsed, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; StickerBot/1.0)' },
    });

    if (!response.ok) throw new Error(`download retornou HTTP ${response.status}`);

    const declared = Number(response.headers.get('content-length') || 0);
    if (declared > maxBytes) throw new Error(`arquivo muito grande (máx. ${config.maxMediaMB} MB)`);

    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`arquivo muito grande (máx. ${config.maxMediaMB} MB)`);
      }
      chunks.push(Buffer.from(value));
    }

    return { buffer: Buffer.concat(chunks), contentType: response.headers.get('content-type') || '' };
  } finally {
    clearTimeout(timer);
  }
}

export function contentMimetype(content) {
  return (
    content?.imageMessage?.mimetype ||
    content?.videoMessage?.mimetype ||
    content?.stickerMessage?.mimetype ||
    content?.documentMessage?.mimetype ||
    ''
  );
}

export function isAnimatedContent(content) {
  return mediaKind(content) === 'video' || Boolean(content?.videoMessage?.gifPlayback);
}
