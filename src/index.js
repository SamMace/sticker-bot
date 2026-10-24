import { startHttpServer } from './http.js';
import { startBot, stopBot } from './bot.js';
import { logger } from './logger.js';
import { config } from './config.js';

const server = startHttpServer();
void startBot();

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'encerrando...');

  const force = setTimeout(() => process.exit(1), 8_000);
  force.unref();

  try {
    await stopBot();
  } catch (error) {
    logger.warn({ err: error }, 'falha ao encerrar o bot');
  }

  server.close(() => process.exit(0));
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => void shutdown(signal));
}

process.on('unhandledRejection', (error) => {
  logger.error({ err: error }, 'promise rejeitada sem tratamento');
});

process.on('uncaughtException', (error) => {
  logger.error({ err: error }, 'exceção não tratada');
});

logger.info({ port: config.port, prefix: config.prefix, dataDir: config.dataDir }, 'bot iniciado');
