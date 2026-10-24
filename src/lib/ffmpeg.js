import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

const execFileAsync = promisify(execFile);

export async function runFfmpeg(args, { timeoutMs = 120_000 } = {}) {
  try {
    const { stdout, stderr } = await execFileAsync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-y', ...args],
      { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 },
    );
    return { stdout, stderr };
  } catch (error) {
    const detail = (error.stderr || error.message || '').toString().trim();
    throw new Error(`ffmpeg falhou: ${detail.slice(0, 800)}`);
  }
}

export async function runFfprobe(args, { timeoutMs = 30_000 } = {}) {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-hide_banner', '-loglevel', 'error', ...args],
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
    );
    return stdout;
  } catch (error) {
    const detail = (error.stderr || error.message || '').toString().trim();
    throw new Error(`ffprobe falhou: ${detail.slice(0, 500)}`);
  }
}

/**
 * Grava um buffer temporariamente e garante a limpeza da pasta.
 */
export async function withTempFile(buffer, extension, fn) {
  const dir = await fs.mkdtemp(path.join(config.tmpDir, 'job-'));
  const file = path.join(dir, `input.${extension || 'bin'}`);
  await fs.writeFile(file, buffer);
  try {
    return await fn(file, dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function probeDurationSeconds(file) {
  try {
    const out = await runFfprobe([
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      file,
    ]);
    const value = Number.parseFloat(out.trim());
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
