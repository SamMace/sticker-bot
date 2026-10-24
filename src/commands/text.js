import { config } from '../config.js';
import { addStickerMetadata } from '../lib/webp.js';
import { composeOverlay, encodeStaticWebp, squarePng, stickerToPng } from '../lib/image.js';
import { firstFramePng, framesToAnimatedWebp } from '../lib/video.js';
import { attpFrames, bratPng, memeSvg, renderTextPng, stextPng } from '../lib/text.js';
import { buildQuotedMessage, downloadMedia, getText, unwrapMessage } from '../lib/media.js';
import { UserError, truncate } from './helpers.js';

function metadata(ctx, emojis = ['🎨']) {
  return {
    pack: ctx.settings.pack,
    author: ctx.settings.author,
    packId: ctx.settings.packId,
    emojis,
  };
}

function textFromContext(ctx) {
  const args = ctx.args.trim();
  if (args) return args;

  const quoted = buildQuotedMessage(ctx.msg, ctx.content);
  if (quoted) {
    const quotedText = getText(unwrapMessage(quoted.message));
    if (quotedText) return quotedText;
  }

  return '';
}

function requireText(ctx, usage) {
  const text = truncate(textFromContext(ctx), 180);
  if (!text) throw new UserError(`manda um texto. Ex.: ${usage}`);
  return text;
}

export const ttpCommand = {
  name: 'ttp',
  category: 'Texto',
  description: 'Cria figurinha estática com texto.',
  usage: '!ttp seu texto',
  async run(ctx) {
    const text = requireText(ctx, '!ttp bom dia');
    const png = await renderTextPng({
      text,
      background: '#ffffff',
      color: '#111111',
      fontFamily: "'Liberation Sans', 'DejaVu Sans', sans-serif",
      fontWeight: 'bold',
      maxFont: 120,
      minFont: 20,
      padding: 34,
    });

    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });
    await ctx.reply({ sticker: await addStickerMetadata(webp, metadata(ctx, ['💬'])) });
  },
};

export const stextCommand = {
  name: 'stext',
  aliases: ['textsolid', 'texto'],
  category: 'Texto',
  description: 'Cria figurinha de texto com fundo transparente.',
  usage: '!stext seu texto',
  async run(ctx) {
    const text = requireText(ctx, '!stext bom dia');
    const png = await stextPng(text);
    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });
    await ctx.reply({ sticker: await addStickerMetadata(webp, metadata(ctx, ['💬'])) });
  },
};

export const bratCommand = {
  name: 'brat',
  aliases: ['brattext'],
  category: 'Texto',
  description: 'Cria figurinha no estilo brat (texto preto e fundo branco).',
  usage: '!brat seu texto',
  async run(ctx) {
    const text = requireText(ctx, '!brat seu texto');
    const png = await bratPng(text);
    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });
    await ctx.reply({ sticker: await addStickerMetadata(webp, metadata(ctx, ['🟩'])) });
  },
};

export const attpCommand = {
  name: 'attp',
  aliases: ['attp2'],
  category: 'Texto',
  description: 'Cria figurinha animada com texto colorido.',
  usage: '!attp seu texto',
  async run(ctx) {
    const text = requireText(ctx, '!attp bom dia');
    const frames = await attpFrames(text, { frames: 24, size: config.stickerSize });
    const webp = await framesToAnimatedWebp(frames, { fps: 12, limitKB: config.animatedLimitKB });
    await ctx.reply({ sticker: await addStickerMetadata(webp, metadata(ctx, ['🌈'])) });
  },
};

export const smemeCommand = {
  name: 'smeme',
  aliases: ['meme', 'memefig'],
  category: 'Figurinhas',
  description: 'Coloca texto de meme em cima de uma imagem e vira figurinha.',
  usage: '!smeme texto de cima | texto de baixo (respondendo a uma imagem)',
  async run(ctx) {
    const media = ctx.media;
    if (!media) throw new UserError('responda a uma imagem ou vídeo para criar o meme.');

    let source;
    try {
      const buffer = await downloadMedia(ctx.sock, media.message);
      if (media.kind === 'image') source = await squarePng(buffer);
      else if (media.kind === 'video') source = await squarePng(await firstFramePng(buffer));
      else if (media.kind === 'sticker') source = await stickerToPng(buffer);
      else throw new UserError('mídia não suportada para meme.');
    } catch (error) {
      if (error instanceof UserError) throw error;
      throw new UserError(`não consegui preparar a imagem: ${error.message}`);
    }

    const [top, bottom] = ctx.args.includes('|')
      ? ctx.args.split('|').map((part) => part.trim())
      : [ctx.args.trim(), ''];

    if (!top && !bottom) throw new UserError('escreva o texto. Ex.: !smeme quando o | café acaba');

    const svg = memeSvg({ top, bottom, size: config.stickerSize });
    const png = await composeOverlay(source, svg, config.stickerSize);
    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });
    await ctx.reply({ sticker: await addStickerMetadata(webp, metadata(ctx, ['😂'])) });
  },
};
