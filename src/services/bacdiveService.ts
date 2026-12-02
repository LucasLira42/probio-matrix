import { config } from "../config";
import type { GrowthConditions, ProbioticStrain, TaxonomyInfo } from "../types";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Client for the BacDive REST API (https://bacdive.dsmz.de/api/bacdive/).
 */
export class BacDiveService {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly ttlMs = 3600 * 1000;

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  private setCached<T>(key: string, value: T): void {
    this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (config.bacdiveEmail && config.bacdivePassword) {
      const token = Buffer.from(
        `${config.bacdiveEmail}:${config.bacdivePassword}`
      ).toString("base64");
      headers.Authorization = `Basic ${token}`;
    }
    return headers;
  }

  async searchByTaxonomy(
    genus: string,
    species = "",
    limit = 10
  ): Promise<Record<string, unknown>[]> {
    const cacheKey = `tax:${genus}:${species}:${limit}`;
    const cached = this.getCached<Record<string, unknown>[]>(cacheKey);
    if (cached) return cached;

    const query = `${genus} ${species}`.trim();
    const url = new URL(`${config.bacdiveApiUrl}/taxon/`);
    url.searchParams.set("search", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", String(limit));

    try {
      const res = await fetch(url, {
        headers: this.getAuthHeaders(),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { results?: Record<string, unknown>[] };
      const results = data.results ?? [];
      this.setCached(cacheKey, results);
      return results;
    } catch {
      return [];
    }
  }

  async getStrainById(bacdiveId: number): Promise<Record<string, unknown> | null> {
    const cacheKey = `id:${bacdiveId}`;
    const cached = this.getCached<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    try {
      const res = await fetch(
        `${config.bacdiveApiUrl}/bacdive_id/${bacdiveId}/?format=json`,
        {
          headers: this.getAuthHeaders(),
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { results?: Record<string, unknown>[] };
      const first = data.results?.[0] ?? null;
      if (first) this.setCached(cacheKey, first);
      return first;
    } catch {
      return null;
    }
  }

  parseGrowthConditions(raw: Record<string, unknown>): GrowthConditions {
    const culture = (raw.culture_conditions ?? {}) as Record<string, unknown>;
    const tempData = culture.culture_temp;
    let tempOpt = 37;
    let tempMin = 15;
    let tempMax = 45;

    if (Array.isArray(tempData) && tempData.length > 0) {
      const first = tempData[0] as Record<string, unknown>;
      tempOpt = Number(first.temp ?? 37);
      tempMin = Number(first.range_min ?? tempOpt - 15);
      tempMax = Number(first.range_max ?? tempOpt + 10);
    }

    const phData = culture.culture_pH;
    let phOpt = 6.5;
    let phMin = 4.0;
    let phMax = 8.0;

    if (Array.isArray(phData) && phData.length > 0) {
      const first = phData[0] as Record<string, unknown>;
      phOpt = Number(first.pH ?? 6.5);
      phMin = Number(first.range_min ?? phOpt - 2);
      phMax = Number(first.range_max ?? phOpt + 1.5);
    }

    return {
      temperature_min: tempMin,
      temperature_opt: tempOpt,
      temperature_max: tempMax,
      ph_min: phMin,
      ph_opt: phOpt,
      ph_max: phMax,
      oxygen_requirement: "facultative anaerobe",
      nacl_tolerance_percent: 2.0,
    };
  }

  parseToStrain(
    raw: Record<string, unknown>,
    bacdiveId: number | null = null
  ): ProbioticStrain {
    const taxRaw = raw.taxonomy_name;
    const taxObj = (
      Array.isArray(taxRaw) ? (taxRaw[0] ?? {}) : (taxRaw ?? {})
    ) as Record<string, string>;

    const taxonomy: TaxonomyInfo = {
      domain: taxObj.domain ?? "Bacteria",
      phylum: taxObj.phylum ?? "",
      order: taxObj.order ?? "",
      family: taxObj.family ?? "",
      genus: taxObj.genus ?? "Unknown",
      species: taxObj.species ?? "",
      strain: taxObj.subspecies ?? "",
    };

    const name = [taxonomy.genus, taxonomy.species, taxonomy.strain]
      .filter(Boolean)
      .join(" ");

    return {
      id: `bacdive_${bacdiveId ?? "unknown"}`,
      name,
      taxonomy,
      growth_conditions: this.parseGrowthConditions(raw),
      health_benefits: [],
      mechanisms_of_action: [],
      safety_status: "Unknown",
      recommended_dose_cfu: "1e9",
      food_applications: [],
      survival_in_gi_tract: "",
      clinical_evidence_level: "moderate",
      sources: ["bacdive"],
      bacdive_id: bacdiveId,
    };
  }

  async searchProbioticStrains(
    query: string,
    limit = 10
  ): Promise<ProbioticStrain[]> {
    const [genus = query, species = ""] = query.trim().split(/\s+/, 2);
    const rawResults = await this.searchByTaxonomy(genus, species, limit);
    const strains: ProbioticStrain[] = [];

    for (const raw of rawResults) {
      const urlStr = String(raw.url ?? "");
      let bid: number | null = null;
      let detail: Record<string, unknown> = raw;

      if (urlStr.includes("/bacdive_id/")) {
        const parsed = Number(urlStr.split("/bacdive_id/")[1]?.replace(/\//g, ""));
        if (!Number.isNaN(parsed)) {
          bid = parsed;
          const fetched = await this.getStrainById(bid);
          if (fetched) detail = fetched;
        }
      }

      strains.push(this.parseToStrain(detail, bid));
    }

    return strains.slice(0, limit);
  }
}
