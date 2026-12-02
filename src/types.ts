import { z } from "zod";

// ═══════════════════════════════════════════════════════
//  Enums & Schemas (Zod)
// ═══════════════════════════════════════════════════════

export const SafetyStatusSchema = z.enum([
  "QPS",
  "GRAS",
  "IDA",
  "Novel Food",
  "Unknown",
]);
export type SafetyStatus = z.infer<typeof SafetyStatusSchema>;

export const DietaryRestrictionSchema = z.enum([
  "vegan",
  "vegetarian",
  "lactose_free",
  "gluten_free",
  "sugar_free",
  "kosher",
  "halal",
  "nut_free",
  "soy_free",
]);
export type DietaryRestriction = z.infer<typeof DietaryRestrictionSchema>;

export const HealthGoalSchema = z.enum([
  "digestive_health",
  "immune_support",
  "mental_health",
  "skin_health",
  "weight_management",
  "allergy_reduction",
  "cholesterol_reduction",
  "glycemic_control",
  "satiety_protein",
  "general_wellness",
]);
export type HealthGoal = z.infer<typeof HealthGoalSchema>;

export const FoodCategorySchema = z.enum([
  "dairy",
  "dairy_dessert",
  "plant_based",
  "fermented",
  "beverage",
  "confectionery",
  "bakery",
  "supplement",
  "frozen",
]);
export type FoodCategory = z.infer<typeof FoodCategorySchema>;

export const PreferredTextureSchema = z.enum([
  "creamy",
  "aerated",
  "firm",
  "layered",
  "fluid",
  "any",
]);
export type PreferredTexture = z.infer<typeof PreferredTextureSchema>;

export const SensoryPreferencesSchema = z.object({
  desired_sweetness: z.number().min(0).max(10).default(6.0),
  acidity_tolerance: z.number().min(0).max(10).default(5.0),
  preferred_texture: PreferredTextureSchema.default("any"),
  fermented_habit_high: z.boolean().default(false),
});
export type SensoryPreferences = z.infer<typeof SensoryPreferencesSchema>;

export const UserPreferencesSchema = z.object({
  preferred_foods: z.array(z.string()).min(1),
  dietary_restrictions: z.array(DietaryRestrictionSchema).default([]),
  has_aplv: z.boolean().default(false),
  is_immunocompromised: z.boolean().default(false),
  health_goals: z.array(HealthGoalSchema).default(["general_wellness"]),
  sensory_preferences: SensoryPreferencesSchema.default({}),
  allergens_to_avoid: z.array(z.string()).default([]),
  prefer_plant_based: z.boolean().default(false),
  max_results: z.number().int().min(1).max(20).default(5),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const StrainSearchRequestSchema = z.object({
  query: z.string().min(2),
  genus: z.string().optional(),
  health_benefit: HealthGoalSchema.optional(),
  food_application: z.string().optional(),
  limit: z.number().int().min(1).max(50).default(10),
});
export type StrainSearchRequest = z.infer<typeof StrainSearchRequestSchema>;

// ═══════════════════════════════════════════════════════
//  Domain Interfaces
// ═══════════════════════════════════════════════════════

export interface TaxonomyInfo {
  domain: string;
  phylum: string;
  class?: string;
  order: string;
  family: string;
  genus: string;
  species: string;
  strain: string;
}

export interface GrowthConditions {
  temperature_min: number;
  temperature_opt: number;
  temperature_max: number;
  ph_min: number;
  ph_opt: number;
  ph_max: number;
  oxygen_requirement: string;
  nacl_tolerance_percent: number;
}

export interface ProbioticStrain {
  id: string;
  name: string;
  taxonomy: TaxonomyInfo;
  growth_conditions: GrowthConditions;
  health_benefits: string[];
  mechanisms_of_action: string[];
  safety_status: SafetyStatus;
  recommended_dose_cfu: string;
  food_applications: string[];
  survival_in_gi_tract: string;
  clinical_evidence_level: string;
  sources: string[];
  bacdive_id: number | null;
}

export interface SensoryProfile {
  sweetness: number;
  acidity: number;
  creaminess: number;
  firmness: number;
  aeration: number;
  fermented_note: number;
  syneresis_control: number;
}

export interface MatrixProperties {
  ph_range: [number, number];
  water_activity: number;
  processing_temperature_max: number;
  inoculation_temperature_c?: number | null;
  shelf_life_days: number;
  requires_refrigeration: boolean;
  fermentation_involved: boolean;
  fat_content_percent: number;
  sugar_content_percent: number;
  contains_dairy_protein?: boolean;
  contains_lactose?: boolean;
  prebiotic_fibers?: string[];
}

export interface FoodMatrix {
  id: string;
  name: string;
  category: FoodCategory;
  description: string;
  properties: MatrixProperties;
  sensory_profile: SensoryProfile;
  compatible_genera: string[];
  incorporation_methods: string[];
  dietary_tags: DietaryRestriction[];
  is_plant_based: boolean;
  base_ingredients: string[];
}

export interface ConsumerReviewInsight {
  source: string;
  product_category: string;
  rating: number | null;
  title: string;
  text: string;
  sensory_signals: string[];
}

export interface ConsumerInsightsResponse {
  query: string;
  insights: ConsumerReviewInsight[];
  market_benchmarks: string[];
  sources_used: string[];
}

export interface CompatibilityDetail {
  ph_compatible: boolean;
  temperature_compatible: boolean;
  oxygen_compatible: boolean;
  sensory_match_score: number;
  anvisa_dose_compliant: boolean;
  survival_estimate: "excellent" | "good" | "moderate" | "poor";
  notes: string;
}

export interface Recommendation {
  strain: ProbioticStrain;
  food_matrix: FoodMatrix;
  compatibility_score: number;
  compatibility_details: CompatibilityDetail;
  expected_benefits: string[];
  references: string[];
}

export interface RecommendationResponse {
  user_preferences: UserPreferences;
  recommendations: Recommendation[];
  ai_summary: string;
  consumer_insights_used: ConsumerReviewInsight[];
  data_sources_used: string[];
  generated_at: string;
}
