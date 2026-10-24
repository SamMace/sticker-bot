import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';
import { runFfmpeg, withTempFile } from './ffmpeg.js';

function buildFilter({ mode, size, fps }) {
  const scale =
    mode === 'crop'
      ? `scale=${size}:${size}:force_original_aspect_ratio=increase,crop=${size}:${size}`
      : `scale=${size}:${size}:force_original_aspect_ratio=decrease,` +
        `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;

  return `fps=${fps},${scale}`;
}

/**
 * Vídeo/GIF -> WebP animado, tentando caber no limite de 500 KB.
 */
export async function encodeAnimatedWebp(input, { mode = 'fit', limitKB = 500, size = 512, maxSeconds = 8 } = {}) {
  return withTempFile(input, 'input', async (inputFile, dir) => {
    const attempts = [
      { quality: 62, fps: 12, seconds: Math.min(maxSeconds, 8), size },
      { quality: 42, fps: 10, seconds: Math.min(maxSeconds, 6), size },
      { quality: 28, fps: 8, seconds: Math.min(maxSeconds, 5), size: Math.round(size * 0.875) },
      { quality: 18, fps: 6, seconds: Math.min(maxSeconds, 4), size: Math.round(size * 0.75) },
    ];

    let best = null;

    for (const [index, attempt] of attempts.entries()) {
      const output = path.join(dir, `out-${index}.webp`);
      await runFfmpeg([
        '-i', inputFile,
        '-t', String(attempt.seconds),
        '-vf', buildFilter({ mode, size: attempt.size, fps: attempt.fps }),
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-quality', String(attempt.quality),
        '-preset', 'picture',
        '-loop', '0',
        '-pix_fmt', 'yuva420p',
        '-an',
        output,
      ]);

      const buffer = await fs.readFile(output);
      if (!best || buffer.length < best.length) best = buffer;
      if (buffer.length <= limitKB * 1024) return buffer;
    }

    return best;
  });
}

export async function animatedWebpToMp4(input) {
  const { frames, fps } = await extractAnimatedWebpFrames(input);
  if (frames.length === 0) throw new Error('figurinha animada sem frames');

  const dir = await fs.mkdtemp(path.join(config.tmpDir, 'mp4-'));
  try {
    await Promise.all(
      frames.map((frame, index) =>
        fs.writeFile(path.join(dir, `frame-${String(index).padStart(3, '0')}.png`), frame),
      ),
    );

    const output = path.join(dir, 'out.mp4');
    await runFfmpeg([
      '-framerate', String(fps),
      '-i', path.join(dir, 'frame-%03d.png'),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-movflags', '+faststart',
      '-an',
      output,
    ]);
    return fs.readFile(output);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function animatedWebpToGif(input) {
  const { frames, fps } = await extractAnimatedWebpFrames(input);
  if (frames.length === 0) throw new Error('figurinha animada sem frames');

  const dir = await fs.mkdtemp(path.join(config.tmpDir, 'gif-'));
  try {
    await Promise.all(
      frames.map((frame, index) =>
        fs.writeFile(path.join(dir, `frame-${String(index).padStart(3, '0')}.png`), frame),
      ),
    );

    const output = path.join(dir, 'out.gif');
    await runFfmpeg([
      '-framerate', String(fps),
      '-i', path.join(dir, 'frame-%03d.png'),
      '-filter_complex',
      '[0:v]split[a][b];[a]palettegen=reserve_transparent=1:stats_mode=diff[p];' +
        '[b][p]paletteuse=alpha_threshold=128:dither=sierra2_4a',
      '-loop', '0',
      output,
    ]);
    return fs.readFile(output);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function extractAnimatedWebpFrames(input) {
  const meta = await sharp(input, { animated: true, failOn: 'none' }).metadata();
  const pages = meta.pages || 1;
  const delays = meta.delay || [];
  const averageDelay = delays.length > 0 ? delays.reduce((sum, value) => sum + value, 0) / delays.length : 100;
  const fps = Math.max(5, Math.min(20, Math.round(1000 / Math.max(20, averageDelay)) || 12));

  const frames = [];
  for (let index = 0; index < pages; index += 1) {
    frames.push(await sharp(input, { page: index, failOn: 'none' }).png().toBuffer());
  }

  return { frames, fps };
}

export async function firstFramePng(input) {
  return withTempFile(input, 'input', async (inputFile, dir) => {
    const output = path.join(dir, 'frame.png');
    await runFfmpeg(['-i', inputFile, '-frames:v', '1', output]);
    return fs.readFile(output);
  });
}

export async function framesToAnimatedWebp(frames, { fps = 12, limitKB = 500 } = {}) {
  const dir = await fs.mkdtemp(path.join(config.tmpDir, 'frames-'));
  try {
    await Promise.all(
      frames.map((frame, index) =>
        fs.writeFile(path.join(dir, `frame-${String(index).padStart(3, '0')}.png`), frame),
      ),
    );

    let best = null;
    for (const quality of [72, 55, 40, 28]) {
      const output = path.join(dir, `out-${quality}.webp`);
      await runFfmpeg([
        '-framerate', String(fps),
        '-i', path.join(dir, 'frame-%03d.png'),
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-quality', String(quality),
        '-loop', '0',
        '-pix_fmt', 'yuva420p',
        output,
      ]);

      const buffer = await fs.readFile(output);
      if (!best || buffer.length < best.length) best = buffer;
      if (buffer.length <= limitKB * 1024) return buffer;
    }

    return best;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}


