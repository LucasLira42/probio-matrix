import { GoogleGenerativeAI } from "@google/generative-ai";
import { config } from "../config";
import type {
  CompatibilityDetail,
  ConsumerReviewInsight,
  FoodMatrix,
  ProbioticStrain,
  RecommendationResponse,
  UserPreferences,
} from "../types";

export interface RankedCandidate {
  strain: ProbioticStrain;
  matrix: FoodMatrix;
  score: number;
  detail: CompatibilityDetail;
}

const SYSTEM_PROMPT = `You are ProbioMatrix AI — a food scientist specializing in probiotics, sensory analysis, and functional dairy & plant-based matrices.
Synthesize scientific data (BacDive, Probio-Ichnos), real consumer signals (Amazon Reviews 2023), and sensory profiles into cohesive, evidence-based recommendations.

Guidelines:
1. Ground every recommendation in strain mechanisms, pH, temperature, and GI survival.
2. Strictly respect safety filters (APLV milk protein allergy, lactose intolerance, sugar restriction, immunosuppression) and cite QPS/GRAS status + ANVISA daily dose (>= 10^8 CFU/serving).
3. Connect sensory attributes (sweetness, acidity, creaminess, texture, syneresis control) to user preferences.
4. Provide practical formulation guidance (e.g., cooling base paste to 10°C before inoculation, symbiotic prebiotic syrups like yacon/inulin).
5. Reply in clear, well-structured Markdown.`;

/**
 * Gemini AI Synthesizer with deterministic local fallback.
 */
export class AISynthesizer {
  private readonly genAI: GoogleGenerativeAI | null = config.geminiApiKey
    ? new GoogleGenerativeAI(config.geminiApiKey)
    : null;

  private buildContext(
    preferences: UserPreferences,
    candidates: RankedCandidate[],
    consumerInsights: ConsumerReviewInsight[]
  ): string {
    const sp = preferences.sensory_preferences;
    const lines: string[] = [
      "## Consumer Profile",
      `- Preferred foods: ${preferences.preferred_foods.join(", ")}`,
      `- Restrictions: ${preferences.dietary_restrictions.join(", ") || "none"}`,
      `- APLV (milk protein allergy): ${preferences.has_aplv ? "YES (hard block)" : "No"}`,
      `- Immunocompromised: ${preferences.is_immunocompromised ? "YES (medical caution)" : "No"}`,
      `- Health goals: ${preferences.health_goals.join(", ")}`,
      `- Sensory profile: sweetness ${sp.desired_sweetness}/10, acidity tolerance ${sp.acidity_tolerance}/10, texture: ${sp.preferred_texture}`,
    ];

    if (consumerInsights.length > 0) {
      lines.push("\n## Consumer Signals (Amazon Reviews 2023)");
      for (const ins of consumerInsights.slice(0, 3)) {
        lines.push(
          `- [${ins.product_category} | ${ins.rating ?? "?"}★] ${ins.title}: "${ins.text.slice(0, 160)}..." (signals: ${ins.sensory_signals.join(", ")})`
        );
      }
    }

    lines.push("\n## Ranked Candidates (Strain × Matrix)");
    candidates.forEach((c, idx) => {
      const msp = c.matrix.sensory_profile;
      lines.push(
        `\n### #${idx + 1} — Score: ${Math.round(c.score * 100)}%`,
        `Strain: ${c.strain.name} (${c.strain.safety_status}, ${c.strain.recommended_dose_cfu} CFU)`,
        `- Benefits: ${c.strain.health_benefits.slice(0, 4).join("; ")}`,
        `Matrix: ${c.matrix.name} (pH ${c.matrix.properties.ph_range[0]}-${c.matrix.properties.ph_range[1]}, inoculation: ${c.matrix.properties.inoculation_temperature_c ?? c.matrix.properties.processing_temperature_max}°C)`,
        `- Sensory: sweetness ${msp.sweetness}, acidity ${msp.acidity}, creaminess ${msp.creaminess}, syneresis control ${msp.syneresis_control}`,
        `- Compatibility: ${c.detail.notes}`
      );
    });

    return lines.join("\n");
  }

  async synthesize(
    preferences: UserPreferences,
    candidates: RankedCandidate[],
    consumerInsights: ConsumerReviewInsight[] = []
  ): Promise<string> {
    if (!this.genAI) {
      return this.fallbackSynthesis(preferences, candidates);
    }

    const context = this.buildContext(preferences, candidates, consumerInsights);
    const prompt = `Generate a cohesive, personalized recommendation focusing on the top ${preferences.max_results} candidates:\n\n${context}`;

    try {
      const model = this.genAI.getGenerativeModel({
        model: config.geminiModel,
        systemInstruction: SYSTEM_PROMPT,
      });

      const result = await model.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: config.aiTemperature,
          maxOutputTokens: config.aiMaxTokens,
        },
      });

      const text = result.response.text();
      return text || this.fallbackSynthesis(preferences, candidates);
    } catch {
      return this.fallbackSynthesis(preferences, candidates);
    }
  }

  private fallbackSynthesis(
    preferences: UserPreferences,
    candidates: RankedCandidate[]
  ): string {
    const parts: string[] = [
      "# 🧬 ProbioMatrix Recommendations\n",
      `Based on your preferences for **${preferences.preferred_foods.join(", ")}** ` +
        `(desired sweetness ${preferences.sensory_preferences.desired_sweetness}/10, ` +
        `acidity tolerance ${preferences.sensory_preferences.acidity_tolerance}/10) ` +
        `and goals (**${preferences.health_goals.join(", ")}**), we evaluated ${candidates.length} strain × matrix pairs.\n`,
    ];

    candidates.slice(0, preferences.max_results).forEach((c, idx) => {
      parts.push(
        `## ${idx + 1}. ${c.strain.name} → ${c.matrix.name} (${Math.round(c.score * 100)}% match)`,
        `- **Safety & Dose**: ${c.strain.safety_status} | ${c.strain.recommended_dose_cfu} CFU (${c.detail.anvisa_dose_compliant ? "✅ ANVISA OK" : "⚠️ Check dose"})`,
        `- **Benefits**: ${c.strain.health_benefits.slice(0, 3).join("; ")}`,
        `- **Compatibility & Sensory**: ${c.detail.notes}`,
        `- **Formulation**: ${c.matrix.incorporation_methods.slice(0, 2).join("; ")}\n`
      );
    });

    if (preferences.is_immunocompromised) {
      parts.push(
        "⚠️ **Clinical Caution**: Immunosuppression was flagged — consult a physician before consuming live probiotics."
      );
    }

    parts.push(
      "\n---\n*Sources: BacDive (DSMZ), Probio-Ichnos, Amazon Reviews 2023 (McAuley-Lab) & peer-reviewed literature.*"
    );
    return parts.join("\n");
  }

  async generateFullResponse(
    preferences: UserPreferences,
    candidates: RankedCandidate[],
    sourcesUsed: string[],
    consumerInsights: ConsumerReviewInsight[] = []
  ): Promise<RecommendationResponse> {
    const aiSummary = await this.synthesize(
      preferences,
      candidates,
      consumerInsights
    );

    const recommendations = candidates
      .slice(0, preferences.max_results)
      .map((c) => ({
        strain: c.strain,
        food_matrix: c.matrix,
        compatibility_score: c.score,
        compatibility_details: c.detail,
        expected_benefits: c.strain.health_benefits.slice(0, 5),
        references: c.strain.sources,
      }));

    return {
      user_preferences: preferences,
      recommendations,
      ai_summary: aiSummary,
      consumer_insights_used: consumerInsights,
      data_sources_used: sourcesUsed,
      generated_at: new Date().toISOString(),
    };
  }
}
