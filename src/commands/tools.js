import { config } from '../config.js';
import { allCommands, findCommand } from './registry.js';
import { addStickerMetadata } from '../lib/webp.js';
import { encodeStaticWebp } from '../lib/image.js';
import { encodeAnimatedWebp } from '../lib/video.js';
import { buildQuotedMessage, fetchUrlBuffer, mediaExtension } from '../lib/media.js';
import { UserError, formatBytes, formatUptime, parseFlags } from './helpers.js';

const CATEGORY_ORDER = ['Figurinhas', 'Texto', 'Conversão', 'Ajustes', 'Utilidades'];

export const helpCommand = {
  name: 'help',
  aliases: ['menu', 'ajuda', 'comandos'],
  category: 'Utilidades',
  description: 'Mostra a lista de comandos.',
  usage: '!help [comando]',
  async run(ctx) {
    const query = ctx.args.trim().toLowerCase();

    if (query) {
      const command = findCommand(query);
      if (!command) throw new UserError(`não conheço o comando *${query}*.`);
      await ctx.replyText(
        `*${config.prefix}${command.name}*\n${command.description}\n\n` +
          `📌 Uso: ${command.usage}\n` +
          (command.aliases?.length ? `🔁 Também: ${command.aliases.map((alias) => `${config.prefix}${alias}`).join(', ')}` : ''),
      );
      return;
    }

    const grouped = new Map();
    for (const command of allCommands()) {
      if (!grouped.has(command.category)) grouped.set(command.category, []);
      grouped.get(command.category).push(command);
    }

    const categories = [...grouped.keys()].sort(
      (a, b) => (CATEGORY_ORDER.indexOf(a) + 1 || 99) - (CATEGORY_ORDER.indexOf(b) + 1 || 99),
    );

    const sections = categories.map((category) => {
      const lines = grouped
        .get(category)
        .map((command) => `• *${config.prefix}${command.name}* — ${command.description.split('.')[0]}.`)
        .join('\n');
      return `*${category}*\n${lines}`;
    });

    await ctx.replyText(
      `🤖 *${config.botName}*\n\n${sections.join('\n\n')}\n\n` +
        `_Use ${config.prefix}help <comando> para ver detalhes._`,
    );
  },
};

export const pingCommand = {
  name: 'ping',
  aliases: ['alive'],
  category: 'Utilidades',
  description: 'Testa se o bot está respondendo.',
  usage: '!ping',
  async run(ctx) {
    const elapsed = Math.max(0, Date.now() - (ctx.receivedAt || Date.now()));
    await ctx.replyText(`🏓 Pong! ${elapsed} ms`);
  },
};

export const statusCommand = {
  name: 'status',
  aliases: ['info'],
  category: 'Utilidades',
  description: 'Mostra status, memória e fila de conversão.',
  usage: '!status',
  async run(ctx) {
    const runtime = ctx.runtime || {};
    const memory = process.memoryUsage();
    const uptime = (Date.now() - (runtime.startedAt || Date.now())) / 1000;

    await ctx.replyText(
      `📊 *Status*\n\n` +
        `🔌 Conexão: *${runtime.connected ? 'conectado' : 'desconectado'}*\n` +
        `📱 Conta: *${runtime.me || '—'}*\n` +
        `⏱️ Online há: *${formatUptime(uptime)}*\n` +
        `🧠 Memória: *${formatBytes(memory.rss)}*\n` +
        `⚙️ Fila: *${runtime.queueSize ?? 0}* job(s)\n` +
        `🐧 Node: *${process.version}*`,
    );
  },
};

export const idCommand = {
  name: 'id',
  aliases: ['jid'],
  category: 'Utilidades',
  description: 'Mostra os identificadores do chat (útil para depurar).',
  usage: '!id',
  async run(ctx) {
    await ctx.replyText(
      `🆔 *IDs*\n\n` +
        `Chat: \`${ctx.chatJid}\`\n` +
        `Chat alternativo: \`${ctx.msg.key.remoteJidAlt || '—'}\`\n` +
        `Remetente: \`${ctx.msg.key.participant || ctx.msg.key.participantAlt || '—'}\`\n` +
        `Eu: \`${ctx.sock.user?.id || '—'}\`\n` +
        `Meu LID: \`${ctx.sock.user?.lid || '—'}\``,
    );
  },
};

export const delCommand = {
  name: 'del',
  aliases: ['delete', 'apagar'],
  category: 'Utilidades',
  description: 'Apaga a mensagem citada (quando permitido).',
  usage: '!del (respondendo a uma mensagem)',
  async run(ctx) {
    const quoted = buildQuotedMessage(ctx.msg, ctx.content);
    if (!quoted) throw new UserError('responda à mensagem que deseja apagar.');

    await ctx.sock.sendMessage(ctx.chatJid, { delete: quoted.key });
    await ctx.replyText('🗑️ Mensagem apagada.');
  },
};

export const surlCommand = {
  name: 'surl',
  aliases: ['figurl', 'stickerurl'],
  category: 'Figurinhas',
  description: 'Cria figurinha a partir de uma URL de imagem, GIF ou vídeo.',
  usage: '!surl https://exemplo.com/imagem.png [crop] [pack=Nome] [author=Nome]',
  async run(ctx) {
    const { flags, words } = parseFlags(ctx.args);
    const url = words.find((word) => /^https?:\/\//i.test(word));

    if (!url) throw new UserError('manda uma URL http/https. Ex.: !surl https://site/imagem.png');

    const { buffer, contentType } = await fetchUrlBuffer(url);
    if (buffer.length === 0) throw new UserError('a URL não retornou conteúdo.');

    const mode = flags.crop || words.includes('crop') ? 'crop' : 'fit';
    const extension = mediaExtension(null, buffer);
    const isVideo = contentType.startsWith('video/') || contentType.includes('gif') || ['gif', 'mp4', 'webm', 'mov'].includes(extension);

    let sticker;
    if (isVideo) {
      sticker = await encodeAnimatedWebp(buffer, {
        mode,
        limitKB: config.animatedLimitKB,
        size: config.stickerSize,
      });
    } else if (extension === 'webp') {
      sticker = buffer;
    } else {
      sticker = await encodeStaticWebp(buffer, {
        mode,
        limitKB: config.staticLimitKB,
        size: config.stickerSize,
      });
    }

    const finalBuffer = await addStickerMetadata(sticker, {
      pack: flags.pack || ctx.settings.pack,
      author: flags.author || ctx.settings.author,
      packId: ctx.settings.packId,
    });

    await ctx.reply({ sticker: finalBuffer });
  },
};
