import type { ProductCandidate } from '@cestavoa/shared';
import type { CartItemInput, StoreAdapter } from './vtex.js';

/** Placeholder para v2 (Verdemar e Villefort Entrega via VipCommerce). */
export class VipCommerceAdapter implements StoreAdapter {
  constructor(private readonly storeName: string) {}

  async getRegionId(): Promise<string | null> {
    throw new Error(`VipCommerceAdapter (${this.storeName}) previsto para a v2.`);
  }

  async search(): Promise<ProductCandidate[]> {
    throw new Error(`VipCommerceAdapter (${this.storeName}) previsto para a v2.`);
  }

  cartLink(_items: CartItemInput[]): string {
    throw new Error(`VipCommerceAdapter (${this.storeName}) previsto para a v2.`);
  }
}
