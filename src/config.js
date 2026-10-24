import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));

export const config = {
  prefix: process.env.PREFIX || '!',
  botName: process.env.BOT_NAME || 'Figurinhas',
  defaultPack: process.env.DEFAULT_PACK || 'Figurinhas',
  defaultAuthor: process.env.DEFAULT_AUTHOR || 'Bot pessoal',
  port: Number(process.env.PORT || 3000),
  publicPort: Number(process.env.DASHBOARD_PORT || process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dataDir,
  authDir: path.join(dataDir, 'auth'),
  tmpDir: path.join(dataDir, 'tmp'),
  cacheDir: path.join(dataDir, 'cache'),
  settingsFile: path.join(dataDir, 'settings.json'),
  sessionBackupDir: path.join(dataDir, 'auth-backups'),
  allowAllChats: process.env.ALLOW_ALL_CHATS === 'true',
  autoSticker: process.env.AUTO_STICKER === 'true',
  pairingNumber: (process.env.PAIRING_NUMBER || '').replace(/\D/g, ''),
  dashboardToken: process.env.DASHBOARD_TOKEN || '',
  logLevel: process.env.LOG_LEVEL || 'info',
  maxMediaMB: Number(process.env.MAX_MEDIA_MB || 32),
  staticLimitKB: Number(process.env.STATIC_LIMIT_KB || 100),
  animatedLimitKB: Number(process.env.ANIMATED_LIMIT_KB || 500),
  stickerSize: Number(process.env.STICKER_SIZE || 512),
};

for (const dir of [config.dataDir, config.authDir, config.tmpDir, config.cacheDir, config.sessionBackupDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
