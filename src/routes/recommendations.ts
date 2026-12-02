import { Router } from "express";
import { AISynthesizer, type RankedCandidate } from "../services/aiSynthesizer";
import { BacDiveService } from "../services/bacdiveService";
import { ConsumerInsightsService } from "../services/consumerInsightsService";
import { FoodMatrixService } from "../services/foodMatrixService";
import { ProbioService } from "../services/probioService";
import { UserPreferencesSchema, type ProbioticStrain } from "../types";

export const recommendationsRouter = Router();

const probio = new ProbioService();
const food = new FoodMatrixService();
const bacdive = new BacDiveService();
const insights = new ConsumerInsightsService();
const ai = new AISynthesizer();

recommendationsRouter.post("/", async (req, res) => {
  const parsed = UserPreferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const preferences = parsed.data;
  const sourcesUsed: string[] = [];

  // 1. Match food matrices with strict safety filters (APLV, dietary, plant-based)
  const restrictions =
    preferences.dietary_restrictions.length > 0
      ? preferences.dietary_restrictions
      : undefined;

  let matchedMatrices = food.findMatricesForPreferences(
    preferences.preferred_foods,
    restrictions,
    preferences.prefer_plant_based,
    preferences.has_aplv
  );

  if (matchedMatrices.length === 0) {
    matchedMatrices = food.searchMatrices({
      plantBasedOnly: preferences.prefer_plant_based,
      dietaryRestrictions: restrictions,
      hasAplv: preferences.has_aplv,
      limit: 10,
    });
  }

  if (matchedMatrices.length === 0 && !preferences.has_aplv) {
    matchedMatrices = food.getAllMatrices().slice(0, 5);
  }

  // 2. Gather relevant probiotic strains
  const strainMap = new Map<string, ProbioticStrain>();
  for (const goal of preferences.health_goals) {
    for (const s of probio.getStrainsForHealthGoal(goal, 10)) {
      if (!strainMap.has(s.id)) strainMap.set(s.id, s);
    }
  }
  sourcesUsed.push("probio-ichnos");

  if (strainMap.size < 3) {
    for (const s of probio.getAllStrains()) {
      if (!strainMap.has(s.id)) strainMap.set(s.id, s);
    }
  }

  const allStrains = Array.from(strainMap.values());

  try {
    for (const strain of allStrains.slice(0, 2)) {
      if (strain.bacdive_id) {
        await bacdive.getStrainById(strain.bacdive_id);
      }
    }
    sourcesUsed.push("bacdive");
  } catch {
    // BacDive optional
  }

  // 3. Consumer insights (Amazon Reviews 2023 + Brazilian benchmarks)
  const consumerResp = await insights.getInsightsForPreferences(
    preferences.preferred_foods,
    3
  );
  sourcesUsed.push(...consumerResp.sources_used);

  // 4. Score strain × matrix × sensory compatibility
  const candidates: RankedCandidate[] = [];
  for (const strain of allStrains) {
    for (const matrix of matchedMatrices) {
      const { score, detail } = food.calculateCompatibility(
        strain,
        matrix,
        preferences.sensory_preferences
      );
      candidates.push({ strain, matrix, score, detail });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const topCandidates = candidates.slice(0, preferences.max_results * 2);

  // 5. Synthesize with Gemini AI
  const response = await ai.generateFullResponse(
    preferences,
    topCandidates,
    Array.from(new Set(sourcesUsed)),
    consumerResp.insights
  );

  res.json(response);
});
