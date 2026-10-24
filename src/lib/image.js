import sharp from 'sharp';

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

/**
 * Converte imagem estática em WebP 512x512, reduzindo qualidade/tamanho
 * até caber no limite do WhatsApp.
 */
export async function encodeStaticWebp(input, { mode = 'fit', limitKB = 100, size = 512 } = {}) {
  const fit = mode === 'crop' ? 'cover' : 'contain';
  let best = null;

  for (const currentSize of [size, Math.round(size * 0.875), Math.round(size * 0.75), Math.round(size * 0.625)]) {
    for (const quality of [90, 78, 66, 54, 42, 30]) {
      const output = await sharp(input, { failOn: 'none' })
        .rotate()
        .resize(currentSize, currentSize, { fit, background: TRANSPARENT })
        .webp({ quality, effort: 4, alphaQuality: 90 })
        .toBuffer();

      if (!best || output.length < best.length) best = output;
      if (output.length <= limitKB * 1024) return output;
    }
  }

  return best;
}

/**
 * Recorte circular com transparência.
 */
export async function makeCirclePng(input, size = 512) {
  const base = await sharp(input, { failOn: 'none' })
    .rotate()
    .resize(size, size, { fit: 'cover' })
    .png()
    .toBuffer();

  const mask = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#ffffff"/></svg>`,
  );

  return sharp(base)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

export async function stickerIsAnimated(input) {
  try {
    const meta = await sharp(input, { animated: true, failOn: 'none' }).metadata();
    return (meta.pages || 1) > 1;
  } catch {
    return false;
  }
}

export async function stickerToPng(input) {
  return sharp(input, { page: 0, failOn: 'none' })
    .png()
    .toBuffer();
}

export async function squarePng(input, size = 512) {
  return sharp(input, { failOn: 'none' })
    .rotate()
    .resize(size, size, { fit: 'cover' })
    .png()
    .toBuffer();
}

export async function composeOverlay(imageBuffer, svg, size = 512) {
  const base = await squarePng(imageBuffer, size);
  return sharp(base)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .png()
    .toBuffer();
}

export async function imageSize(input) {
  const meta = await sharp(input, { failOn: 'none' }).metadata();
  return { width: meta.width || 0, height: meta.height || 0, format: meta.format };
}
