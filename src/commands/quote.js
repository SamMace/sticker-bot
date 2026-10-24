import { config } from '../config.js';
import { addStickerMetadata } from '../lib/webp.js';
import { encodeStaticWebp } from '../lib/image.js';
import { quoteCardPng } from '../lib/quote.js';
import { buildQuotedMessage, fetchUrlBuffer, getText, unwrapMessage } from '../lib/media.js';
import { UserError, truncate } from './helpers.js';

export const qcCommand = {
  name: 'qc',
  aliases: ['quote', 'citar'],
  category: 'Figurinhas',
  description: 'Cria um cartão de citação em formato de figurinha.',
  usage: '!qc texto (ou respondendo a uma mensagem)',
  async run(ctx) {
    const quoted = buildQuotedMessage(ctx.msg, ctx.content);
    const text = truncate(
      ctx.args.trim() || (quoted ? getText(unwrapMessage(quoted.message)) : ''),
      220,
    );

    if (!text) throw new UserError('escreva um texto ou responda a uma mensagem. Ex.: !qc bom dia');

    const name = truncate(ctx.msg.pushName || 'Você', 28);
    const avatarJid = quoted?.key?.participant || quoted?.key?.remoteJid || ctx.senderJid;

    let avatarBuffer = null;
    try {
      const url = await ctx.sock.profilePictureUrl(avatarJid, 'image');
      if (url) {
        const result = await fetchUrlBuffer(url, { maxBytes: 4 * 1024 * 1024 });
        avatarBuffer = result.buffer;
      }
    } catch {
      // Sem foto: segue com o cartão sem avatar.
    }

    const png = await quoteCardPng({ name, text, avatarBuffer, size: config.stickerSize });
    const webp = await encodeStaticWebp(png, { mode: 'fit', limitKB: config.staticLimitKB });

    await ctx.reply({
      sticker: await addStickerMetadata(webp, {
        pack: ctx.settings.pack,
        author: ctx.settings.author,
        packId: ctx.settings.packId,
        emojis: ['💬'],
      }),
    });
  },
};
