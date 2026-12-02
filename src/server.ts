import path from "path";
import cors from "cors";
import express from "express";
import { config } from "./config";
import { consumersRouter } from "./routes/consumers";
import { recommendationsRouter } from "./routes/recommendations";
import { searchRouter } from "./routes/search";

const app = express();

app.use(cors());
app.use(express.json());

// Serve static Web UI
const publicDir = path.resolve(__dirname, "..", "public");
app.use(express.static(publicDir));

// API routes
app.use("/api/search", searchRouter);
app.use("/api/recommendations", recommendationsRouter);
app.use("/api/consumers", consumersRouter);

app.get("/api/health", (_req, res) => {
  res.json({
    name: "ProbioMatrix API (TypeScript / Node.js)",
    version: "1.1.0",
    status: "online",
    sources: {
      bacdive: config.bacdiveEmail ? "configured" : "public_or_optional",
      probio_ichnos: "local_curated_data",
      amazon_reviews_2023: "huggingface_api_with_fallback",
      gemini_ai: config.geminiApiKey ? "configured" : "fallback_mode",
    },
    endpoints: {
      search_strains: "POST /api/search/strains",
      list_strains: "GET /api/search/strains",
      search_foods: "GET /api/search/foods",
      recommendations: "POST /api/recommendations",
      consumer_insights: "GET /api/consumers/insights",
      synthetic_test: "GET /api/consumers/synthetic-test",
    },
  });
});

app.listen(config.port, () => {
  console.log(`🧬 ProbioMatrix (TS/Node.js) running at http://localhost:${config.port}`);
  console.log(
    `   Gemini AI: ${config.geminiApiKey ? "configured" : "fallback mode (set GEMINI_API_KEY in .env)"}`
  );
});
