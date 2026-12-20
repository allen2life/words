export interface LoongAppEntry {
  id: string;
  name: { zh: string; en: string };
  tagline: { zh: string; en: string };
  url: string;
  landingUrl: string;
  category: string;
  status: string;
}

export interface LoongRegistry {
  version: string;
  updatedAt: string;
  apps: LoongAppEntry[];
}

export class LoongRegistryClient {
  private readonly registryUrl: string;

  constructor(registryUrl = 'https://loongclan.xyz/registry.json') {
    this.registryUrl = registryUrl;
  }

  async fetchRegistry(): Promise<LoongRegistry> {
    const res = await fetch(this.registryUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Failed to fetch registry (${res.status})`);
    return res.json();
  }
}
