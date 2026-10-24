import { updateSettings, getSettings } from '../lib/settings.js';
import { truncate } from './helpers.js';

export const setpackCommand = {
  name: 'setpack',
  aliases: ['pack', 'pacote'],
  category: 'Ajustes',
  description: 'Define o nome padrão do pacote de figurinhas.',
  usage: '!setpack Meu Pacote',
  async run(ctx) {
    const value = truncate(ctx.args.trim(), 40);
    if (!value) {
      await ctx.replyText(`📦 Pacote atual: *${getSettings().pack}*`);
      return;
    }
    updateSettings({ pack: value });
    await ctx.replyText(`✅ Pacote padrão agora é *${value}*.`);
  },
};

export const setauthorCommand = {
  name: 'setauthor',
  aliases: ['author', 'autor'],
  category: 'Ajustes',
  description: 'Define o autor padrão das figurinhas.',
  usage: '!setauthor Seu Nome',
  async run(ctx) {
    const value = truncate(ctx.args.trim(), 40);
    if (!value) {
      await ctx.replyText(`✍️ Autor atual: *${getSettings().author}*`);
      return;
    }
    updateSettings({ author: value });
    await ctx.replyText(`✅ Autor padrão agora é *${value}*.`);
  },
};

export const settingsCommand = {
  name: 'settings',
  aliases: ['config', 'ajustes'],
  category: 'Ajustes',
  description: 'Mostra as configurações atuais.',
  usage: '!settings',
  async run(ctx) {
    const settings = getSettings();
    await ctx.replyText(
      `⚙️ *Configurações*\n\n` +
        `📦 Pacote: *${settings.pack}*\n` +
        `✍️ Autor: *${settings.author}*\n` +
        `🎨 Auto-figurinha: *${settings.autoSticker ? 'ligado' : 'desligado'}*\n` +
        `🆔 Pack ID: \`${settings.packId}\``,
    );
  },
};

export const autostickerCommand = {
  name: 'autosticker',
  aliases: ['autofig', 'auto'],
  category: 'Ajustes',
  description: 'Converte automaticamente toda imagem/vídeo recebido em figurinha.',
  usage: '!autosticker on|off',
  async run(ctx) {
    const value = ctx.args.trim().toLowerCase();
    if (!['on', 'off', '1', '0', 'ligar', 'desligar'].includes(value)) {
      const settings = getSettings();
      await ctx.replyText(`🎨 Auto-figurinha está *${settings.autoSticker ? 'ligado' : 'desligado'}*.\nUse *!autosticker on* ou *!autosticker off*.`);
      return;
    }

    const enabled = ['on', '1', 'ligar'].includes(value);
    updateSettings({ autoSticker: enabled });
    await ctx.replyText(`🎨 Auto-figurinha *${enabled ? 'ligado' : 'desligado'}*.`);
  },
};
