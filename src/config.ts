import dotenv from "dotenv";

dotenv.config();

export interface AppConfig {
  port: number;
  geminiApiKey: string;
  geminiModel: string;
  aiTemperature: number;
  aiMaxTokens: number;
  bacdiveEmail: string;
  bacdivePassword: string;
  bacdiveApiUrl: string;
}

export const config: AppConfig = {
  port: Number(process.env.PORT ?? 3000),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.0-flash",
  aiTemperature: Number(process.env.AI_TEMPERATURE ?? 0.7),
  aiMaxTokens: Number(process.env.AI_MAX_TOKENS ?? 4096),
  bacdiveEmail: process.env.BACDIVE_EMAIL ?? "",
  bacdivePassword: process.env.BACDIVE_PASSWORD ?? "",
  bacdiveApiUrl: "https://bacdive.dsmz.de/api/bacdive",
};
