import strainsData from "../data/probiotic_strains.json";
import type { HealthGoal, ProbioticStrain } from "../types";

const BENEFIT_GOAL_MAP: Record<string, HealthGoal[]> = {
  diarr: ["digestive_health"],
  intestin: ["digestive_health"],
  constipa: ["digestive_health"],
  digest: ["digestive_health"],
  sii: ["digestive_health"],
  trânsito: ["digestive_health"],
  flatulência: ["digestive_health"],
  inchaço: ["digestive_health"],
  imun: ["immune_support"],
  nk: ["immune_support"],
  iga: ["immune_support"],
  infecç: ["immune_support"],
  respirat: ["immune_support"],
  alergia: ["allergy_reduction"],
  alérgic: ["allergy_reduction"],
  dermatite: ["allergy_reduction", "skin_health"],
  atópic: ["allergy_reduction", "skin_health"],
  pele: ["skin_health"],
  ansiedade: ["mental_health"],
  estresse: ["mental_health"],
  sono: ["mental_health"],
  cognitiv: ["mental_health"],
  cortisol: ["mental_health"],
  gaba: ["mental_health"],
  colesterol: ["cholesterol_reduction"],
  lipídic: ["cholesterol_reduction"],
  ldl: ["cholesterol_reduction"],
  cardiovascular: ["cholesterol_reduction"],
  peso: ["weight_management"],
  obesidade: ["weight_management"],
  glicêm: ["glycemic_control"],
  saciedade: ["satiety_protein"],
  proteín: ["satiety_protein"],
  antioxidant: ["general_wellness"],
  vitamina: ["general_wellness"],
};

export interface StrainSearchOptions {
  query?: string;
  genus?: string;
  healthGoal?: HealthGoal;
  foodApplication?: string;
  limit?: number;
}

/**
 * Curated probiotic strains service (Probio-Ichnos style).
 */
export class ProbioService {
  private readonly strains: ProbioticStrain[] = strainsData as ProbioticStrain[];

  getAllStrains(): ProbioticStrain[] {
    return [...this.strains];
  }

  getStrainById(id: string): ProbioticStrain | undefined {
    return this.strains.find((s) => s.id === id);
  }

  searchStrains(options: StrainSearchOptions = {}): ProbioticStrain[] {
    const { query = "", genus, healthGoal, foodApplication, limit = 10 } = options;
    let results = [...this.strains];

    if (genus) {
      const g = genus.toLowerCase();
      results = results.filter(
        (s) =>
          s.taxonomy.genus.toLowerCase().includes(g) ||
          s.name.toLowerCase().includes(g)
      );
    }

    if (healthGoal) {
      results = results.filter((s) => this.matchesGoal(s, healthGoal));
    }

    if (foodApplication) {
      const app = foodApplication.toLowerCase();
      results = results.filter((s) =>
        s.food_applications.some((a) => a.toLowerCase().includes(app))
      );
    }

    if (query.trim()) {
      const q = query.toLowerCase();
      results = results
        .map((s) => ({ strain: s, score: this.textMatchScore(s, q) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.strain);
    }

    return results.slice(0, limit);
  }

  getStrainsForHealthGoal(goal: HealthGoal, limit = 10): ProbioticStrain[] {
    return this.searchStrains({ healthGoal: goal, limit });
  }

  private matchesGoal(strain: ProbioticStrain, goal: HealthGoal): boolean {
    const fullText = [
      ...strain.health_benefits,
      ...strain.mechanisms_of_action,
    ]
      .join(" ")
      .toLowerCase();

    return Object.entries(BENEFIT_GOAL_MAP).some(
      ([keyword, goals]) => goals.includes(goal) && fullText.includes(keyword)
    );
  }

  private textMatchScore(strain: ProbioticStrain, q: string): number {
    let score = 0;
    if (strain.name.toLowerCase().includes(q)) score += 10;
    if (strain.taxonomy.genus.toLowerCase().includes(q)) score += 8;
    if (strain.taxonomy.species.toLowerCase().includes(q)) score += 7;
    for (const b of strain.health_benefits) {
      if (b.toLowerCase().includes(q)) score += 5;
    }
    for (const a of strain.food_applications) {
      if (a.toLowerCase().includes(q)) score += 4;
    }
    for (const m of strain.mechanisms_of_action) {
      if (m.toLowerCase().includes(q)) score += 3;
    }
    return score;
  }
}
