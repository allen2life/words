import type { ApiResponse } from './types';

export interface EntitlementItem {
  sku: string;
  status: string;
  grantedAt: number;
  expiresAt: number;
}

export interface EntitlementsResult {
  appId: string;
  userHash: string;
  activeSkus: string[];
  entitlements: EntitlementItem[];
}

export class LoongEntitlementClient {
  private readonly baseUrl: string;

  constructor(baseUrl = 'https://api.loongclan.xyz') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async getEntitlements(appId: string, userHash: string): Promise<ApiResponse<EntitlementsResult>> {
    const params = new URLSearchParams({ appId, userHash: userHash.toLowerCase() });
    const res = await fetch(`${this.baseUrl}/api/v1/entitlements?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });
    return res.json();
  }
}
