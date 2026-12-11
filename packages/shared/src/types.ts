export type StoreId = 'apoio' | 'supernosso' | 'atacadao' | 'verdemar' | 'villefort';
export type SearchMode = 'intelligent-search' | 'catalog-system';
export type PlatformType = 'vtex' | 'vipcommerce';

export interface StoreConfig {
  id: StoreId;
  name: string;
  group: string;
  platform: PlatformType;
  baseUrl: string;
  checkoutBaseUrl: string;
  salesChannel: string;
  searchMode: SearchMode;
  minOrderCents: number;
  estimatedShippingCents: number;
  shippingNote: string;
  active: boolean;
}

export interface RequestedSize {
  value: number;
  unit: 'g' | 'ml';
  label: string;
}

export interface ParsedListItem {
  id: string;
  rawText: string;
  quantity: number;
  unit?: string;
  searchQuery: string;
  requestedSize?: RequestedSize;
  requestedCount?: number;
}

export interface ProductCandidate {
  skuId: string;
  productId: string;
  sellerId: string;
  name: string;
  brand: string;
  unitPriceCents: number;
  effectivePriceCents: number;
  listPriceCents?: number;
  discountPercent?: number;
  normalizedUnitPriceLabel?: string;
  packQuantity?: number;
  packSizeGramsOrMl?: { value: number; unit: 'g' | 'ml' };
  measurementUnit: string;
  unitMultiplier: number;
  imageUrl: string;
  available: boolean;
}

export interface MatchedItem {
  item: ParsedListItem;
  selected: ProductCandidate | null;
  confidence: number;
  lowConfidence: boolean;
  alternatives: ProductCandidate[];
  suggestions?: ProductCandidate[];
  cartQuantity?: number;
  lineTotalCents: number;
}

export interface StoreComparisonResult {
  storeId: StoreId;
  storeName: string;
  group: string;
  totalCents: number;
  matchedCount: number;
  totalItems: number;
  sameCoverage: boolean;
  missing: ParsedListItem[];
  lowConfidence: MatchedItem[];
  matched: MatchedItem[];
  shortCartUrl: string;
  rawCartUrl: string;
  minOrderCents: number;
  estimatedShippingCents: number;
  belowMinOrder: boolean;
  missingEstimatedCents: number;
  missingFallbackStoreName?: string | null;
  estimatedFullCents: number;
  shippingNote: string;
  quotedAt: string;
}

export interface SplitCartLeg {
  storeId: StoreId;
  storeName: string;
  itemCount: number;
  subtotalCents: number;
  estimatedShippingCents: number;
  belowMinOrder: boolean;
  minOrderCents: number;
  shortCartUrl: string;
  rawCartUrl: string;
  itemNames: string[];
}

export interface SplitCartRecommendation {
  legs: [SplitCartLeg, SplitCartLeg];
  coveredCount: number;
  totalItems: number;
  itemsSubtotalCents: number;
  totalShippingCents: number;
  totalWithShippingCents: number;
  savingsVsBestSingleCents: number;
  netSavingsWithShippingCents: number;
  worthIt: boolean;
}

export type PlanTier = 'trial' | 'free' | 'pro';
export type QuotaBlockReason = 'ITEM_LIMIT' | 'MONTHLY_LIMIT';
export type UpgradePlanChoice = 'pro_monthly' | 'pro_yearly' | 'pix_single';

export interface AccountStatus {
  accountId: string;
  email: string | null;
  authenticated: boolean;
  emailVerified?: boolean;
  marketingOptIn?: boolean;
  plan: PlanTier;
  trialUsed: boolean;
  trialEndsAt: string | null;
  trialDaysRemaining: number;
  monthKey: string;
  comparisonsUsedThisMonth: number;
  freeComparisonsLimit: number;
  freeMaxItems: number;
  activePixPassUntil: string | null;
  hasFullAccess: boolean;
  totalSavedCents: number;
  comparisonsCount: number;
}

export interface ComparisonResponse {
  comparisonId: string;
  cep: string;
  items: ParsedListItem[];
  stores: StoreComparisonResult[];
  cheapestStoreId: StoreId | null;
  savingsCents: number;
  comparedAgainstStoreName?: string | null;
  savingsPercent?: number;
  savingsBasis?: 'full' | 'common_items';
  commonItemsCount?: number;
  splitRecommendation?: SplitCartRecommendation | null;
  accountStatus?: AccountStatus;
  quotedAt: string;
}
