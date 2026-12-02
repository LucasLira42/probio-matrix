import { Router } from "express";
import { ConsumerInsightsService } from "../services/consumerInsightsService";

export const consumersRouter = Router();
const insights = new ConsumerInsightsService();

consumersRouter.get("/insights", async (req, res) => {
  const query =
    typeof req.query.query === "string" ? req.query.query : "probiotic yogurt";
  const limit = Math.min(Math.max(Number(req.query.limit ?? 5), 1), 20);
  const data = await insights.getInsightsForPreferences([query], limit);
  res.json(data);
});

consumersRouter.get("/synthetic-test", (req, res) => {
  const qty = Math.min(Math.max(Number(req.query.qty ?? 5), 1), 50);
  res.json({
    warning: "Synthetic data generated via Faker strictly for API testing.",
    count: qty,
    consumers: insights.generateSyntheticConsumersForTesting(qty),
  });
});
