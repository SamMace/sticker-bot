import sharp from 'sharp';
import { escapeXml, fitText } from './text.js';

export async function quoteCardPng({ name = 'Você', text, avatarBuffer = null, size = 512 }) {
  const padding = 40;
  const avatarSize = 96;
  const textWidth = size - padding * 2;
  const { fontSize, lines } = fitText(text, {
    width: textWidth,
    height: size - 250,
    maxFont: 38,
    minFont: 15,
    lineHeight: 1.34,
    widthFactor: 0.55,
    maxLines: 10,
  });

  const totalHeight = lines.length * fontSize * 1.34;
  const firstBaseline = 220 + Math.max(0, (size - 250 - totalHeight) / 2);
  const spans = lines
    .map((line, index) => `<tspan x="${padding}" dy="${index === 0 ? 0 : fontSize * 1.34}">${escapeXml(line)}</tspan>`)
    .join('');

  const svg =
    `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">` +
    `<defs>` +
    `<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">` +
    `<stop offset="0%" stop-color="#101a3a"/><stop offset="55%" stop-color="#22124a"/><stop offset="100%" stop-color="#3b0d3f"/>` +
    `</linearGradient>` +
    `<linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">` +
    `<stop offset="0%" stop-color="#4fd1ff"/><stop offset="100%" stop-color="#b56bff"/>` +
    `</linearGradient>` +
    `</defs>` +
    `<rect width="${size}" height="${size}" fill="url(#bg)"/>` +
    `<rect x="16" y="16" width="${size - 32}" height="${size - 32}" rx="30" fill="#ffffff" fill-opacity="0.055" stroke="#ffffff" stroke-opacity="0.12"/>` +
    `<text x="${padding}" y="196" font-family="Georgia, 'DejaVu Serif', serif" font-size="110" fill="url(#accent)" opacity="0.55">“</text>` +
    `<text x="${padding + avatarSize + 20}" y="92" font-family="'Liberation Sans', 'DejaVu Sans', Arial, sans-serif" font-size="30" font-weight="bold" fill="#ffffff">${escapeXml(name.slice(0, 28))}</text>` +
    `<text x="${padding + avatarSize + 20}" y="124" font-family="'Liberation Sans', 'DejaVu Sans', Arial, sans-serif" font-size="17" fill="#9fb0d0">figurinha citada</text>` +
    `<text x="${padding}" y="${firstBaseline}" font-family="'Liberation Sans', 'DejaVu Sans', Arial, sans-serif" font-size="${fontSize}" font-weight="bold" fill="#f4f7ff">${spans}</text>` +
    `</svg>`;

  let image = sharp(Buffer.from(svg)).png();

  if (avatarBuffer) {
    const mask = Buffer.from(
      `<svg width="${avatarSize}" height="${avatarSize}" xmlns="http://www.w3.org/2000/svg">` +
        `<circle cx="${avatarSize / 2}" cy="${avatarSize / 2}" r="${avatarSize / 2}" fill="#ffffff"/></svg>`,
    );

    try {
      const avatar = await sharp(avatarBuffer, { failOn: 'none' })
        .resize(avatarSize, avatarSize, { fit: 'cover' })
        .composite([{ input: mask, blend: 'dest-in' }])
        .png()
        .toBuffer();

      return sharp(await image.toBuffer())
        .composite([{ input: avatar, top: 50, left: padding }])
        .png()
        .toBuffer();
    } catch {
      // Sem avatar: mantém o cartão sem foto.
    }
  }

  return image.toBuffer();
}
