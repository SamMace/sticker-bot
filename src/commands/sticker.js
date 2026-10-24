import { config } from '../config.js';
import { addStickerMetadata } from '../lib/webp.js';
import { encodeStaticWebp, makeCirclePng, stickerIsAnimated, stickerToPng } from '../lib/image.js';
import { encodeAnimatedWebp, animatedWebpToMp4 } from '../lib/video.js';
import { downloadMedia } from '../lib/media.js';
import { UserError, parseFlags } from './helpers.js';

function packInfo(ctx, flags) {
  return {
    pack: flags.pack || ctx.settings.pack,
    author: flags.author || ctx.settings.author,
    packId: ctx.settings.packId,
  };
}

export const stickerCommand = {
  name: 's',
  aliases: ['sticker', 'fig', 'figurinha', 'stiker', 'f'],
  category: 'Figurinhas',
  description: 'Transforma imagem, GIF ou vídeo em figurinha.',
  usage: '!s [crop|fit] [pack=Nome] [author=Nome]',
  async run(ctx) {
    const { flags, words } = parseFlags(ctx.args);
    const mode = flags.crop || flags.full || words.includes('crop') ? 'crop' : 'fit';
    const circle = Boolean(flags.circle || words.includes('circle') || words.includes('circulo'));
    const media = ctx.media;

    if (!media) {
      throw new UserError('Envie uma imagem/vídeo com o comando na legenda ou responda a uma mídia.');
    }

    let buffer;
    try {
      buffer = await downloadMedia(ctx.sock, media.message);
    } catch (error) {
      throw new UserError(`não consegui baixar a mídia: ${error.message}`);
    }

    let sticker;

    if (media.kind === 'sticker') {
      sticker = buffer;
    } else if (media.kind === 'image') {
      let source = buffer;
      if (circle) source = await makeCirclePng(source, config.stickerSize);
      sticker = await encodeStaticWebp(source, {
        mode,
        limitKB: config.staticLimitKB,
        size: config.stickerSize,
      });
    } else if (media.kind === 'video') {
      if (circle) throw new UserError('recorte circular funciona só com imagens estáticas.');
      sticker = await encodeAnimatedWebp(buffer, {
        mode,
        limitKB: config.animatedLimitKB,
        size: config.stickerSize,
      });
    } else {
      throw new UserError('formato não suportado. Envie imagem, GIF, vídeo ou figurinha.');
    }

    const finalBuffer = await addStickerMetadata(sticker, packInfo(ctx, flags));
    await ctx.reply({ sticker: finalBuffer });
  },
};

export const sticker2Command = {
  name: 's2',
  aliases: ['sticker2', 'fig2'],
  category: 'Figurinhas',
  description: 'Cria figurinha quadrada, sem padding transparente (crop).',
  usage: '!s2 [pack=Nome] [author=Nome]',
  async run(ctx) {
    return stickerCommand.run({
      ...ctx,
      args: `crop ${ctx.args}`.trim(),
    });
  },
};

export const circleCommand = {
  name: 'sc',
  aliases: ['circle', 'circulo', 'stkc', 'figcirc'],
  category: 'Figurinhas',
  description: 'Cria figurinha com recorte circular.',
  usage: '!sc (respondendo ou com legenda em uma imagem)',
  async run(ctx) {
    return stickerCommand.run({
      ...ctx,
      args: `${ctx.args} circle`,
    });
  },
};

export const takeCommand = {
  name: 'take',
  aliases: ['steal', 'roubar', 'rename', 'renomear', 'takestick'],
  category: 'Figurinhas',
  description: 'Copia uma figurinha trocando nome do pacote e autor.',
  usage: '!take [pack=Nome] [author=Nome] (respondendo a uma figurinha)',
  async run(ctx) {
    const { flags } = parseFlags(ctx.args);
    const media = ctx.media;

    if (!media || media.kind !== 'sticker') {
      throw new UserError('responda a uma figurinha para renomear.');
    }

    let sticker;
    try {
      sticker = await downloadMedia(ctx.sock, media.message);
    } catch (error) {
      throw new UserError(`não consegui baixar a figurinha: ${error.message}`);
    }

    const finalBuffer = await addStickerMetadata(sticker, packInfo(ctx, flags));
    await ctx.reply({ sticker: finalBuffer });
  },
};

export const toimgCommand = {
  name: 'toimg',
  aliases: ['toimage', 'imagem', 'figimg'],
  category: 'Conversão',
  description: 'Converte figurinha em imagem (ou GIF, se for animada).',
  usage: '!toimg (respondendo a uma figurinha)',
  async run(ctx) {
    const media = ctx.media;
    if (!media || media.kind !== 'sticker') {
      throw new UserError('responda a uma figurinha.');
    }

    const sticker = await downloadMedia(ctx.sock, media.message);
    const animated = await stickerIsAnimated(sticker);

    if (animated) {
      const mp4 = await animatedWebpToMp4(sticker);
      if (mp4.length > 16 * 1024 * 1024) throw new UserError('GIF grande demais para o WhatsApp.');
      await ctx.reply({ video: mp4, gifPlayback: true, mimetype: 'video/mp4' });
      return;
    }

    const png = await stickerToPng(sticker);
    await ctx.reply({ image: png });
  },
};

export const togifCommand = {
  name: 'togif',
  aliases: ['gif', 'figgif'],
  category: 'Conversão',
  description: 'Converte figurinha animada em GIF.',
  usage: '!togif (respondendo a uma figurinha animada)',
  async run(ctx) {
    const media = ctx.media;
    if (!media || media.kind !== 'sticker') {
      throw new UserError('responda a uma figurinha animada.');
    }

    const sticker = await downloadMedia(ctx.sock, media.message);
    if (!(await stickerIsAnimated(sticker))) {
      const png = await stickerToPng(sticker);
      await ctx.reply({ image: png });
      return;
    }

    const mp4 = await animatedWebpToMp4(sticker);
    await ctx.reply({ video: mp4, gifPlayback: true, mimetype: 'video/mp4' });
  },
};

export const tovideoCommand = {
  name: 'tovideo',
  aliases: ['tomp4', 'figvideo'],
  category: 'Conversão',
  description: 'Converte figurinha animada em vídeo MP4.',
  usage: '!tovideo (respondendo a uma figurinha animada)',
  async run(ctx) {
    const media = ctx.media;
    if (!media || media.kind !== 'sticker') {
      throw new UserError('responda a uma figurinha animada.');
    }

    const sticker = await downloadMedia(ctx.sock, media.message);
    if (!(await stickerIsAnimated(sticker))) throw new UserError('essa figurinha não é animada.');

    const mp4 = await animatedWebpToMp4(sticker);
    await ctx.reply({ video: mp4, mimetype: 'video/mp4' });
  },
};
