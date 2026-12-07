import { VtexAdapter } from '@cestavoa/adapters';
import { DEFAULT_STORES } from '@cestavoa/shared';

const PROBES = ['leite integral', 'arroz 5kg', 'banana'];
const BH_DEFAULT_CEP = '30130010';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface ProbeResult {
  storeId: string;
  probe: string;
  count: number;
  ok: boolean;
}

/** Sonda as 3 lojas VTEX ativas em BH e dispara alerta se alguma retornar vazio. */
export async function runHealthChecks(alertWebhook = process.env.ALERT_WEBHOOK): Promise<ProbeResult[]> {
  const activeStores = DEFAULT_STORES.filter((s) => s.active && s.platform === 'vtex');
  const results: ProbeResult[] = [];
  const failures: ProbeResult[] = [];

  for (const store of activeStores) {
    const adapter = VtexAdapter.fromStoreConfig(store);
    const regionId = await adapter.getRegionId(BH_DEFAULT_CEP).catch(() => null);

    for (const probe of PROBES) {
      const candidates = await adapter.search(probe, regionId, 8).catch(() => []);
      const row: ProbeResult = {
        storeId: store.id,
        probe,
        count: candidates.length,
        ok: candidates.length > 0,
      };
      results.push(row);
      if (!row.ok) failures.push(row);
      await sleep(350);
    }
  }

  console.log('[health-check]', JSON.stringify(results));

  if (failures.length > 0 && alertWebhook) {
    const content =
      '🚨 Alerta cestavoa health-check:\n' +
      failures.map((f) => `- ${f.storeId} ("${f.probe}") retornou 0 itens`).join('\n');

    await fetch(alertWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, text: content }),
    }).catch((err) => console.error('Falha ao enviar alerta:', err));
  }

  return results;
}
