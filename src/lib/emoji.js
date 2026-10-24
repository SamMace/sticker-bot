import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';
import { escapeXml } from './text.js';

const EMOJI_CACHE = path.join(config.cacheDir, 'emoji');
const MIX_CACHE = path.join(config.cacheDir, 'emojimix');
const TWEMOJI_BASE = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg';

let cacheReady = false;
async function ensureCache() {
  if (cacheReady) return;
  await fs.mkdir(EMOJI_CACHE, { recursive: true });
  await fs.mkdir(MIX_CACHE, { recursive: true });
  cacheReady = true;
}

export function splitGraphemes(text) {
  const segmenter = new Intl.Segmenter('pt', { granularity: 'grapheme' });
  return [...segmenter.segment(text)].map((part) => part.segment).filter(Boolean);
}

function codePointVariants(emoji) {
  const points = [...emoji].map((char) => char.codePointAt(0).toString(16));
  const variants = new Set();
  variants.add(points.join('-'));
  variants.add(points.filter((point) => point !== 'fe0f').join('-'));
  const withFe0f = points.map((point) => (point === 'fe0f' ? point : point)).join('-');
  variants.add(withFe0f);
  return [...variants].filter(Boolean);
}

async function download(url, destination, { timeoutMs = 15_000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; StickerBot/1.0)' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    await fs.writeFile(destination, buffer);
    return buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function getEmojiSvg(emoji) {
  await ensureCache();
  const key = [...emoji].map((char) => char.codePointAt(0).toString(16)).join('-');

  for (const variant of codePointVariants(emoji)) {
    const cacheFile = path.join(EMOJI_CACHE, `${variant}.svg`);
    try {
      return await fs.readFile(cacheFile);
    } catch {
      // segue para o download
    }

    try {
      const buffer = await download(`${TWEMOJI_BASE}/${variant}.svg`, cacheFile);
      if (buffer.length > 100) return buffer;
    } catch {
      // tenta a próxima variante
    }
  }

  // Fallback: renderiza com a fonte de emoji do sistema.
  return Buffer.from(
    `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">` +
      `<text x="256" y="380" text-anchor="middle" font-size="330" ` +
      `font-family="'Noto Color Emoji', 'Apple Color Emoji', sans-serif">${escapeXml(emoji)}</text>` +
      `</svg>`,
  );
}

export async function emojiToPng(emoji, size = 512) {
  const svg = await getEmojiSvg(emoji);
  return sharp(svg, { density: 600 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

async function emojiMixFromApi(first, second, size = 512) {
  await ensureCache();
  const key = `${[...first].map((c) => c.codePointAt(0).toString(16)).join('-')}_${[...second]
    .map((c) => c.codePointAt(0).toString(16))
    .join('-')}`;
  const cacheFile = path.join(MIX_CACHE, `${key}.png`);

  try {
    const cached = await fs.readFile(cacheFile);
    if (cached.length > 1000) return cached;
  } catch {
    // baixa abaixo
  }

  const url = `https://emojik.vercel.app/s/${encodeURIComponent(first)}_${encodeURIComponent(second)}?size=${size}`;
  const buffer = await download(url, cacheFile, { timeoutMs: 20_000 });
  if (buffer.length < 1000) throw new Error('resposta inválida do emojimix');
  return buffer;
}

async function emojiMixFallback(first, second, size = 512) {
  const [a, b] = await Promise.all([emojiToPng(first, 300), emojiToPng(second, 300)]);
  const canvas = sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });

  return canvas
    .composite([
      { input: a, top: 106, left: 0 },
      { input: b, top: 106, left: size - 300 },
    ])
    .png()
    .toBuffer();
}

export async function emojiMixToPng(first, second, size = 512) {
  try {
    return await emojiMixFromApi(first, second, size);
  } catch {
    return emojiMixFallback(first, second, size);
  }
}
