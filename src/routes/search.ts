import { Router } from "express";
import { BacDiveService } from "../services/bacdiveService";
import { FoodMatrixService } from "../services/foodMatrixService";
import { ProbioService } from "../services/probioService";
import {
  FoodCategorySchema,
  HealthGoalSchema,
  StrainSearchRequestSchema,
  type ProbioticStrain,
} from "../types";

export const searchRouter = Router();

const probio = new ProbioService();
const food = new FoodMatrixService();
const bacdive = new BacDiveService();

searchRouter.post("/strains", async (req, res) => {
  const parsed = StrainSearchRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { query, genus, health_benefit, food_application, limit } = parsed.data;
  const localResults = probio.searchStrains({
    query,
    genus,
    healthGoal: health_benefit,
    foodApplication: food_application,
    limit,
  });

  const sources = ["probio-ichnos"];
  let bacdiveResults: ProbioticStrain[] = [];
  try {
    bacdiveResults = await bacdive.searchProbioticStrains(query, limit);
    if (bacdiveResults.length > 0) sources.push("bacdive");
  } catch {
    // BacDive optional
  }

  const seen = new Set(localResults.map((s) => s.id));
  const merged = [...localResults];
  for (const bs of bacdiveResults) {
    if (!seen.has(bs.id)) {
      merged.push(bs);
      seen.add(bs.id);
    }
  }

  res.json({
    results: merged.slice(0, limit),
    total: merged.length,
    sources_queried: sources,
  });
});

searchRouter.get("/strains", (req, res) => {
  const goalParsed = req.query.health_goal
    ? HealthGoalSchema.safeParse(req.query.health_goal)
    : null;
  const limit = Math.min(Math.max(Number(req.query.limit ?? 10), 1), 50);

  const results = probio.searchStrains({
    healthGoal: goalParsed?.success ? goalParsed.data : undefined,
    foodApplication:
      typeof req.query.food === "string" ? req.query.food : undefined,
    limit,
  });
  res.json(results);
});

searchRouter.get("/strains/:id", (req, res) => {
  const strain = probio.getStrainById(req.params.id);
  if (!strain) {
    res.status(404).json({ error: `Strain '${req.params.id}' not found` });
    return;
  }
  res.json(strain);
});

searchRouter.get("/foods", (req, res) => {
  const catParsed = req.query.category
    ? FoodCategorySchema.safeParse(req.query.category)
    : null;
  const plantBased = req.query.plant_based === "true";
  const query = typeof req.query.query === "string" ? req.query.query : "";
  const limit = Math.min(Math.max(Number(req.query.limit ?? 20), 1), 50);

  const results = food.searchMatrices({
    query,
    category: catParsed?.success ? catParsed.data : undefined,
    plantBasedOnly: plantBased,
    limit,
  });
  res.json(results);
});

searchRouter.get("/foods/:id", (req, res) => {
  const matrix = food.getMatrixById(req.params.id);
  if (!matrix) {
    res.status(404).json({ error: `Matrix '${req.params.id}' not found` });
    return;
  }
  res.json(matrix);
});
