import sharp from 'sharp';

const SANS = "'Liberation Sans', 'DejaVu Sans', Arial, sans-serif";
const NARROW = "'Liberation Sans Narrow', 'Arial Narrow', 'DejaVu Sans Condensed', sans-serif";
const EMOJI_FALLBACK = "'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji'";

export function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapLines(text, maxChars) {
  const result = [];
  for (const paragraph of String(text).split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length <= maxChars) {
        line = candidate;
      } else {
        if (line) result.push(line);
        line = word;
      }
    }
    if (line) result.push(line);
  }
  return result.length > 0 ? result : [''];
}

export function fitText(text, {
  width,
  height,
  maxFont = 110,
  minFont = 18,
  lineHeight = 1.16,
  widthFactor = 0.58,
  maxLines = 9,
} = {}) {
  for (let fontSize = maxFont; fontSize >= minFont; fontSize -= 2) {
    const maxChars = Math.max(1, Math.floor(width / (fontSize * widthFactor)));
    const lines = wrapLines(text, maxChars);
    const longest = Math.max(...lines.map((line) => line.length));
    const fitsWidth = longest * fontSize * widthFactor <= width;
    const fitsHeight = lines.length * fontSize * lineHeight <= height;
    if (fitsWidth && fitsHeight && lines.length <= maxLines) {
      return { fontSize, lines };
    }
  }

  const fontSize = minFont;
  const maxChars = Math.max(1, Math.floor(width / (fontSize * widthFactor)));
  return { fontSize, lines: wrapLines(text, maxChars).slice(0, maxLines) };
}

function textElement({ lines, fontSize, lineHeight, color, strokeColor, strokeWidth, fontFamily, fontWeight, anchorY = 0.5, align = 'middle' }) {
  const totalHeight = lines.length * fontSize * lineHeight;
  const firstBaseline = 256 - totalHeight / 2 + fontSize * 0.82;
  const x = align === 'left' ? 24 : 256;
  const anchor = align === 'left' ? 'start' : 'middle';

  const spans = lines
    .map((line, index) => {
      const dy = index === 0 ? 0 : fontSize * lineHeight;
      return `<tspan x="${x}" dy="${index === 0 ? 0 : dy}">${escapeXml(line)}</tspan>`;
    })
    .join('');

  const strokeAttrs = strokeColor
    ? ` stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round" paint-order="stroke"`
    : '';

  return (
    `<text x="${x}" y="${firstBaseline}" text-anchor="${anchor}" ` +
    `font-family="${fontFamily}, ${EMOJI_FALLBACK}" font-size="${fontSize}" ` +
    `font-weight="${fontWeight}" fill="${color}"${strokeAttrs}>${spans}</text>`
  );
}

export function buildTextSvg({
  text,
  size = 512,
  background = '#ffffff',
  color = '#000000',
  strokeColor = null,
  strokeWidth = 8,
  fontFamily = SANS,
  fontWeight = 'bold',
  maxFont = 110,
  minFont = 16,
  padding = 40,
  lineHeight = 1.16,
  widthFactor = 0.58,
  gradient = null,
  blur = 0,
}) {
  const width = size - padding * 2;
  const height = size - padding * 2;
  const { fontSize, lines } = fitText(text, { width, height, maxFont, minFont, lineHeight, widthFactor });

  const gradientDef = gradient
    ? `<defs><linearGradient id="textGradient" x1="0%" y1="0%" x2="100%" y2="100%">` +
      `<stop offset="0%" stop-color="${gradient[0]}"/>` +
      `<stop offset="100%" stop-color="${gradient[1]}"/>` +
      `</linearGradient></defs>`
    : '';

  const fill = gradient ? 'url(#textGradient)' : color;
  const textSvg = textElement({
    lines,
    fontSize,
    lineHeight,
    color: fill,
    strokeColor,
    strokeWidth,
    fontFamily,
    fontWeight,
  });

  const svg =
    `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">` +
    `${gradientDef}` +
    `<rect width="${size}" height="${size}" fill="${background}"/>` +
    `${textSvg}` +
    `</svg>`;

  return { svg, fontSize, lines, blur };
}

export async function renderTextPng(options) {
  const { svg, blur } = buildTextSvg(options);
  let image = sharp(Buffer.from(svg)).png();
  if (blur > 0) image = image.blur(blur);
  return image.toBuffer();
}

export async function bratPng(text) {
  return renderTextPng({
    text: String(text).toLowerCase(),
    background: '#ffffff',
    color: '#111111',
    fontFamily: NARROW,
    fontWeight: 'normal',
    maxFont: 132,
    minFont: 22,
    padding: 34,
    lineHeight: 1.08,
    widthFactor: 0.48,
    blur: 0.45,
  });
}

export async function ttpPng(text, { background = '#ffffff', color = '#000000' } = {}) {
  return renderTextPng({
    text,
    background,
    color,
    fontFamily: SANS,
    fontWeight: 'bold',
    maxFont: 120,
    minFont: 20,
    padding: 34,
    strokeColor: background === 'transparent' ? '#000000' : null,
    strokeWidth: 6,
  });
}

export async function stextPng(text) {
  return renderTextPng({
    text,
    background: 'transparent',
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 7,
    fontFamily: SANS,
    fontWeight: 'bold',
    maxFont: 120,
    minFont: 20,
    padding: 30,
  });
}

/**
 * Frames de texto com gradiente arco-íris para gerar WebP animado.
 */
export async function attpFrames(text, { frames = 24, size = 512 } = {}) {
  const { svg } = buildTextSvg({
    text,
    size,
    background: 'transparent',
    color: '#ff2d55',
    strokeColor: '#ffffff',
    strokeWidth: 7,
    fontFamily: SANS,
    fontWeight: 'bold',
    maxFont: 120,
    minFont: 20,
    padding: 30,
    gradient: ['#ff2d55', '#00c2ff'],
  });

  const base = await sharp(Buffer.from(svg)).png().toBuffer();
  const result = [];

  for (let index = 0; index < frames; index += 1) {
    const hue = Math.round((360 / frames) * index);
    const frame = await sharp(base).modulate({ hue }).png().toBuffer();
    result.push(frame);
  }

  return result;
}

export function memeSvg({ top = '', bottom = '', size = 512 }) {
  const parts = [];

  const makePart = (text, position) => {
    if (!text) return '';
    const { fontSize, lines } = fitText(text.toUpperCase(), {
      width: size - 28,
      height: size * 0.36,
      maxFont: 82,
      minFont: 20,
      lineHeight: 1.02,
      widthFactor: 0.56,
      maxLines: 3,
    });
    const total = lines.length * fontSize * 1.02;
    const firstBaseline = position === 'top' ? 12 + fontSize * 0.9 : size - 12 - total + fontSize * 0.9;
    const spans = lines
      .map((line, index) => `<tspan x="${size / 2}" dy="${index === 0 ? 0 : fontSize * 1.02}">${escapeXml(line)}</tspan>`)
      .join('');
    return (
      `<text x="${size / 2}" y="${firstBaseline}" text-anchor="middle" ` +
      `font-family="${SANS}, ${EMOJI_FALLBACK}" font-size="${fontSize}" font-weight="bold" ` +
      `fill="#ffffff" stroke="#000000" stroke-width="8" stroke-linejoin="round" paint-order="stroke">${spans}</text>`
    );
  };

  parts.push(makePart(top, 'top'));
  parts.push(makePart(bottom, 'bottom'));

  return (
    `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">` +
    `${parts.join('')}</svg>`
  );
}
