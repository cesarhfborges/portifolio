import fp from 'fastify-plugin';
import { purgeRaw } from '../modules/analytics/analytics.service.js';

/** De hora em hora: agrega os dias completos e apaga eventos brutos além da retenção. */
export default fp(
  async (app) => {
    const run = async () => {
      try {
        const removed = await purgeRaw(app, app.settings.get('analytics').retentionDays);
        if (removed) app.log.info({ removed }, 'analytics: eventos antigos removidos');
      } catch (err) {
        app.log.warn({ err }, 'analytics: falha na agregação/expurgo');
      }
    };
    const timer = setInterval(run, 3_600_000);
    timer.unref();
    app.addHook('onReady', async () => void run());
    app.addHook('onClose', async () => clearInterval(timer));
  },
  { name: 'analytics-jobs', dependencies: ['prisma', 'settings'] },
);
