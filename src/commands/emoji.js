import { config } from '../config.js';
import { addStickerMetadata } from '../lib/webp.js';
import { encodeStaticWebp } from '../lib/image.js';
import { emojiMixToPng, emojiToPng, splitGraphemes } from '../lib/emoji.js';
import { UserError } from './helpers.js';

function packInfo(ctx) {
  return {
    pack: ctx.settings.pack,
    author: ctx.settings.author,
    packId: ctx.settings.packId,
  };
}

export const emojiCommand = {
  name: 'emoji',
  aliases: ['e', 'figemoji'],
  category: 'Figurinhas',
  description: 'Transforma um emoji em figurinha.',
  usage: '!emoji 😎',
  async run(ctx) {
    const emojis = splitGraphemes(ctx.args.trim());
    if (emojis.length === 0) throw new UserError('manda um emoji. Ex.: !emoji 😎');

    const png = await emojiToPng(emojis[0], config.stickerSize);
    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });
    await ctx.reply({ sticker: await addStickerMetadata(webp, { ...packInfo(ctx), emojis: [emojis[0]] }) });
  },
};

export const emojimixCommand = {
  name: 'emojimix',
  aliases: ['mix', 'emojimix2'],
  category: 'Figurinhas',
  description: 'Mistura dois emojis em uma figurinha.',
  usage: '!emojimix 😀 😎',
  async run(ctx) {
    const emojis = splitGraphemes(ctx.args.trim());
    if (emojis.length < 2) throw new UserError('manda dois emojis. Ex.: !emojimix 😀 😎');

    const png = await emojiMixToPng(emojis[0], emojis[1], config.stickerSize);
    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });
    await ctx.reply({
      sticker: await addStickerMetadata(webp, {
        ...packInfo(ctx),
        emojis: [emojis[0], emojis[1]],
      }),
    });
  },
};
