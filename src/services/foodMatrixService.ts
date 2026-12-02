import matricesData from "../data/food_matrices.json";
import type {
  CompatibilityDetail,
  DietaryRestriction,
  FoodCategory,
  FoodMatrix,
  ProbioticStrain,
  SensoryPreferences,
} from "../types";

export interface MatrixSearchOptions {
  query?: string;
  category?: FoodCategory;
  plantBasedOnly?: boolean;
  dietaryRestrictions?: DietaryRestriction[];
  hasAplv?: boolean;
  limit?: number;
}

/**
 * Food Matrix & Sensory Compatibility Service.
 * Combines NotCo-style plant-based mapping, Gastrograph AI sensory vector distance,
 * and ANVISA probiotic viability checks.
 */
export class FoodMatrixService {
  private readonly matrices: FoodMatrix[] = matricesData as FoodMatrix[];

  getAllMatrices(): FoodMatrix[] {
    return [...this.matrices];
  }

  getMatrixById(id: string): FoodMatrix | undefined {
    return this.matrices.find((m) => m.id === id);
  }

  private passesSafetyFilters(
    matrix: FoodMatrix,
    dietaryRestrictions?: DietaryRestriction[],
    hasAplv = false,
    preferPlantBased = false
  ): boolean {
    if (hasAplv && matrix.properties.contains_dairy_protein) return false;
    if (preferPlantBased && !matrix.is_plant_based) return false;
    if (dietaryRestrictions && dietaryRestrictions.length > 0) {
      if (!dietaryRestrictions.every((r) => matrix.dietary_tags.includes(r))) {
        return false;
      }
    }
    return true;
  }

  searchMatrices(options: MatrixSearchOptions = {}): FoodMatrix[] {
    const {
      query = "",
      category,
      plantBasedOnly = false,
      dietaryRestrictions,
      hasAplv = false,
      limit = 10,
    } = options;

    let results = this.matrices.filter((m) =>
      this.passesSafetyFilters(m, dietaryRestrictions, hasAplv, plantBasedOnly)
    );

    if (category) {
      results = results.filter((m) => m.category === category);
    }

    if (query.trim()) {
      const q = query.toLowerCase();
      results = results
        .map((m) => {
          let score = 0;
          if (m.name.toLowerCase().includes(q)) score += 10;
          if (m.description.toLowerCase().includes(q)) score += 5;
          for (const ing of m.base_ingredients) {
            if (ing.toLowerCase().includes(q)) score += 3;
          }
          return { matrix: m, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.matrix);
    }

    return results.slice(0, limit);
  }

  findMatricesForPreferences(
    preferredFoods: string[],
    dietaryRestrictions?: DietaryRestriction[],
    preferPlantBased = false,
    hasAplv = false
  ): FoodMatrix[] {
    const matched = this.matrices
      .filter((m) =>
        this.passesSafetyFilters(m, dietaryRestrictions, hasAplv, preferPlantBased)
      )
      .map((matrix) => {
        let score = 0;
        for (const pref of preferredFoods) {
          const p = pref.toLowerCase();
          if (matrix.name.toLowerCase().includes(p)) score += 10;
          for (const ing of matrix.base_ingredients) {
            if (ing.toLowerCase().includes(p)) score += 5;
          }
          if (matrix.description.toLowerCase().includes(p)) score += 3;
          if (matrix.category.toLowerCase().includes(p)) score += 4;
        }
        return { matrix, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    return matched.map((x) => x.matrix);
  }

  calculateSensoryMatch(
    matrix: FoodMatrix,
    sensoryPrefs?: SensoryPreferences
  ): { score: number; note: string } {
    if (!sensoryPrefs) {
      return { score: 0.85, note: "Default sensory profile" };
    }

    const sp = matrix.sensory_profile;
    const sweetDiff = Math.abs(sp.sweetness - sensoryPrefs.desired_sweetness) / 10;
    const acidExcess =
      Math.max(0, sp.acidity - sensoryPrefs.acidity_tolerance) / 10;

    let textureBonus = 0;
    const tex = sensoryPrefs.preferred_texture;
    if (tex === "creamy" && sp.creaminess >= 7) textureBonus = 0.1;
    else if (tex === "aerated" && sp.aeration >= 6) textureBonus = 0.1;
    else if (tex === "firm" && sp.firmness >= 6.5) textureBonus = 0.1;
    else if (tex === "layered" && matrix.name.toLowerCase().includes("camadas"))
      textureBonus = 0.15;
    else if (tex === "fluid" && sp.firmness <= 2.5) textureBonus = 0.1;

    const habitPenalty =
      !sensoryPrefs.fermented_habit_high && sp.fermented_note >= 7.5 ? 0.15 : 0;

    const dist = Math.sqrt((sweetDiff ** 2 + acidExcess ** 2) / 2);
    const match = Math.max(0, Math.min(1, 1 - dist + textureBonus - habitPenalty));
    const rounded = Math.round(match * 1000) / 1000;

    return {
      score: rounded,
      note: `Sensory match ${Math.round(rounded * 100)}% (sweetness ${sp.sweetness}/10, acidity ${sp.acidity}/10, creaminess ${sp.creaminess}/10)`,
    };
  }

  calculateCompatibility(
    strain: ProbioticStrain,
    matrix: FoodMatrix,
    sensoryPrefs?: SensoryPreferences
  ): { score: number; detail: CompatibilityDetail } {
    const gc = strain.growth_conditions;
    const props = matrix.properties;
    let score = 0;
    const notes: string[] = [];

    // 1. pH (25%)
    const [phMinM, phMaxM] = props.ph_range;
    const phCompatible = gc.ph_min <= phMaxM && gc.ph_max >= phMinM;
    if (phCompatible) {
      if (gc.ph_opt >= phMinM && gc.ph_opt <= phMaxM) {
        score += 0.25;
        notes.push(`Optimal pH (${gc.ph_opt}) fits matrix (${phMinM}-${phMaxM})`);
      } else {
        score += 0.13;
        notes.push("Tolerable pH for this matrix");
      }
    } else {
      notes.push(`⚠ Matrix pH (${phMinM}-${phMaxM}) outside strain range`);
    }

    // 2. Temperature / Inoculation (20%)
    const effectiveTemp =
      props.inoculation_temperature_c ?? props.processing_temperature_max;
    let tempCompatible = effectiveTemp <= gc.temperature_max;
    if (tempCompatible) {
      score += 0.2;
      if (props.inoculation_temperature_c != null) {
        notes.push(
          `Inoculation at ${props.inoculation_temperature_c}°C preserves live cells`
        );
      }
    } else if (
      strain.taxonomy.genus.includes("Bacillus") ||
      strain.survival_in_gi_tract.toLowerCase().includes("esporo")
    ) {
      score += 0.18;
      tempCompatible = true;
      notes.push("Heat-resistant spores");
    } else {
      notes.push(`⚠ Processing (${effectiveTemp}°C) requires post-cooling addition`);
    }

    // 3. Oxygen (10%)
    const oxyReq = gc.oxygen_requirement.toLowerCase();
    let oxygenCompatible = true;
    if (oxyReq.includes("strict anaerobe")) {
      if (props.fermentation_involved || props.water_activity < 0.5) {
        score += 0.07;
        notes.push("Strict anaerobe — use low-O₂ barrier packaging");
      } else {
        score += 0.03;
        oxygenCompatible = false;
        notes.push("⚠ Strict anaerobe — microencapsulation recommended");
      }
    } else {
      score += 0.1;
    }

    // 4. Genus + documented application (20%)
    const genusMatch = matrix.compatible_genera.some(
      (g) =>
        strain.taxonomy.genus.toLowerCase().includes(g.toLowerCase()) ||
        g.toLowerCase().includes(strain.taxonomy.genus.toLowerCase())
    );
    if (genusMatch) score += 0.12;

    const foodMatch = strain.food_applications.some(
      (app) =>
        matrix.id.replace(/_/g, " ").includes(app.toLowerCase()) ||
        matrix.name.toLowerCase().includes(app.toLowerCase())
    );
    if (foodMatch) score += 0.08;

    // 5. Sensory Match (25%)
    const sensory = this.calculateSensoryMatch(matrix, sensoryPrefs);
    score += 0.25 * sensory.score;
    notes.push(sensory.note);

    if (props.prebiotic_fibers && props.prebiotic_fibers.length > 0) {
      notes.push(`Symbiotic effect (${props.prebiotic_fibers.join(", ")})`);
    }

    const doseVal = Number(strain.recommended_dose_cfu);
    const anvisaCompliant = Number.isNaN(doseVal) ? true : doseVal >= 1e8;

    const finalScore = Math.round(Math.min(score, 1) * 1000) / 1000;
    const survival: CompatibilityDetail["survival_estimate"] =
      finalScore >= 0.75
        ? "excellent"
        : finalScore >= 0.55
        ? "good"
        : finalScore >= 0.35
        ? "moderate"
        : "poor";

    return {
      score: finalScore,
      detail: {
        ph_compatible: phCompatible,
        temperature_compatible: tempCompatible,
        oxygen_compatible: oxygenCompatible,
        sensory_match_score: sensory.score,
        anvisa_dose_compliant: anvisaCompliant,
        survival_estimate: survival,
        notes: notes.join(" | "),
      },
    };
  }
}
