import fs from 'node:fs';
import crypto from 'node:crypto';
import { config } from '../config.js';

const defaults = {
  pack: config.defaultPack,
  author: config.defaultAuthor,
  autoSticker: config.autoSticker,
  packId: crypto.randomUUID(),
  updatedAt: new Date().toISOString(),
};

let current = { ...defaults };

try {
  if (fs.existsSync(config.settingsFile)) {
    const saved = JSON.parse(fs.readFileSync(config.settingsFile, 'utf8'));
    current = { ...defaults, ...saved };
  }
} catch {
  // Arquivo inválido: mantém os padrões.
}

export function getSettings() {
  return { ...current };
}

export function updateSettings(patch) {
  current = { ...current, ...patch, updatedAt: new Date().toISOString() };
  fs.writeFileSync(config.settingsFile, JSON.stringify(current, null, 2));
  return getSettings();
}
