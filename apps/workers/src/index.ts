import { runHealthChecks } from './health.js';

const ONE_HOUR_MS = 60 * 60 * 1000;
const once = process.argv.includes('--once');

async function main() {
  await runHealthChecks();
  if (once) return;

  console.log('Worker de health-check agendado a cada 1h...');
  setInterval(() => {
    runHealthChecks().catch((err) => console.error('Erro no health-check:', err));
  }, ONE_HOUR_MS);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
