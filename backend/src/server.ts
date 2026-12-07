import { env } from './config/env.js';
import { buildApp } from './app.js';
import { runStartupTasks } from './seed/startup.js';

const app = await buildApp();

try {
  await runStartupTasks(app);
} catch (err) {
  app.log.fatal({ err }, 'falha nas tarefas de inicialização (seed/admin)');
  process.exit(1);
}

const shutdown = async (signal: string) => {
  app.log.info(`${signal} recebido, encerrando...`);
  try {
    await app.close();
    process.exit(0);
  } catch (err) {
    app.log.error({ err }, 'falha ao encerrar');
    process.exit(1);
  }
};

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (err) {
  app.log.fatal({ err }, 'falha ao iniciar o servidor');
  process.exit(1);
}
