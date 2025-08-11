import { z } from 'zod';

// =============================================================================
// CORE TYPESCRIPT INTERFACES
// =============================================================================

/**
 * Macronutrient data structure
 */
export interface Macros {
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/**
 * Individual food item with nutritional information
 */
export interface FoodItem {
  name: string;              // lowercase, generic name (no brands)
  portion_grams: number;     // rounded to nearest 5g
  calories_kcal: number;     // rounded to nearest 5kcal
  macros: Macros;
  confidence: number;        // 0-1 range
}

/**
 * Total nutritional values for all food items combined
 */
export interface NutritionTotals {
  calories_kcal: number;
  macros: Macros;
}

/**
 * API request structure for food analysis
 */
export interface AnalyzeRequest {
  image: string;                    // base64 encoded image or URL
  imageType: 'base64' | 'url';
  hints?: string;                   // optional text hints
  demoMode?: boolean;               // enable mock responses
}

/**
 * Complete API response structure
 */
export interface AnalyzeResponse {
  items: FoodItem[];               // max 6 items
  total: NutritionTotals;
  assumptions: string[];           // max 10 assumptions
  notes: string;                   // max 200 characters
  processingTime?: number;         // optional for debugging
}

/**
 * Raw analysis data from OpenAI Vision API (before formatting)
 */
export interface RawAnalysis {
  identified_items: Array<{
    name: string;
    estimated_grams: number;
    calories_per_100g: number;
    protein_per_100g: number;
    carbs_per_100g: number;
    fat_per_100g: number;
    confidence: number;
  }>;
  analysis_notes: string;
  assumptions_made: string[];
}

// =============================================================================
// ZOD VALIDATION SCHEMAS
// =============================================================================

/**
 * Schema for macronutrient validation
 */
export const MacrosSchema = z.object({
  protein_g: z.number().int().min(0),
  carbs_g: z.number().int().min(0),
  fat_g: z.number().int().min(0)
});

/**
 * Schema for individual food item validation
 * Enforces rounding rules: 5g portions, 5kcal calories
 */
export const FoodItemSchema = z.object({
  name: z.string()
    .min(1, "Food name cannot be empty")
    .max(50, "Food name too long")
    .regex(/^[a-z\s,.-]+$/, "Food name must be lowercase with no brand names"),
  portion_grams: z.number()
    .int("Portion must be an integer")
    .min(5, "Minimum portion is 5g")
    .refine(val => val % 5 === 0, "Portion must be rounded to nearest 5g"),
  calories_kcal: z.number()
    .int("Calories must be an integer")
    .min(0, "Calories cannot be negative")
    .refine(val => val % 5 === 0, "Calories must be rounded to nearest 5kcal"),
  macros: MacrosSchema,
  confidence: z.number()
    .min(0, "Confidence cannot be less than 0")
    .max(1, "Confidence cannot be greater than 1")
});

/**
 * Schema for nutrition totals validation
 */
export const NutritionTotalsSchema = z.object({
  calories_kcal: z.number().int().min(0),
  macros: MacrosSchema
});

/**
 * Schema for API request validation
 */
export const AnalyzeRequestSchema = z.object({
  image: z.string().min(1, "Image data is required"),
  imageType: z.enum(['base64', 'url'], {
    message: "Image type must be 'base64' or 'url'"
  }),
  hints: z.string().max(200, "Hints must be 200 characters or less").optional(),
  demoMode: z.boolean().optional().default(false)
});

/**
 * Schema for complete API response validation
 * Enforces max 6 items, max 10 assumptions, max 200 char notes
 */
export const AnalyzeResponseSchema = z.object({
  items: z.array(FoodItemSchema)
    .min(1, "At least one food item is required")
    .max(6, "Maximum 6 food items allowed"),
  total: NutritionTotalsSchema,
  assumptions: z.array(z.string())
    .max(10, "Maximum 10 assumptions allowed"),
  notes: z.string()
    .max(200, "Notes must be 200 characters or less"),
  processingTime: z.number().min(0).optional()
});

/**
 * Schema for raw OpenAI analysis validation
 */
export const RawAnalysisSchema = z.object({
  identified_items: z.array(z.object({
    name: z.string(),
    estimated_grams: z.number().positive(),
    calories_per_100g: z.number().min(0),
    protein_per_100g: z.number().min(0),
    carbs_per_100g: z.number().min(0),
    fat_per_100g: z.number().min(0),
    confidence: z.number().min(0).max(1)
  })),
  analysis_notes: z.string(),
  assumptions_made: z.array(z.string())
});

// =============================================================================
// VALIDATION FUNCTIONS
// =============================================================================

/**
 * Validates and parses an analyze request
 */
export function validateAnalyzeRequest(data: unknown): AnalyzeRequest {
  return AnalyzeRequestSchema.parse(data);
}

/**
 * Validates and parses an analyze response
 */
export function validateAnalyzeResponse(data: unknown): AnalyzeResponse {
  return AnalyzeResponseSchema.parse(data);
}

/**
 * Validates and parses raw analysis data from OpenAI
 */
export function validateRawAnalysis(data: unknown): RawAnalysis {
  return RawAnalysisSchema.parse(data);
}

/**
 * Validates that individual food item values sum to totals (mathematical consistency)
 */
export function validateMathematicalConsistency(response: AnalyzeResponse): boolean {
  const calculatedTotals = response.items.reduce(
    (totals, item) => ({
      calories_kcal: totals.calories_kcal + item.calories_kcal,
      macros: {
        protein_g: totals.macros.protein_g + item.macros.protein_g,
        carbs_g: totals.macros.carbs_g + item.macros.carbs_g,
        fat_g: totals.macros.fat_g + item.macros.fat_g
      }
    }),
    {
      calories_kcal: 0,
      macros: { protein_g: 0, carbs_g: 0, fat_g: 0 }
    }
  );

  return (
    calculatedTotals.calories_kcal === response.total.calories_kcal &&
    calculatedTotals.macros.protein_g === response.total.macros.protein_g &&
    calculatedTotals.macros.carbs_g === response.total.macros.carbs_g &&
    calculatedTotals.macros.fat_g === response.total.macros.fat_g
  );
}

/**
 * Applies rounding rules to ensure 5g portions and 5kcal calories
 */
export function applyRoundingRules(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/**
 * Rounds portion to nearest 5g with minimum of 5g
 */
export function roundPortion(grams: number): number {
  const rounded = applyRoundingRules(grams, 5);
  return Math.max(5, rounded); // Ensure minimum of 5g
}

/**
 * Rounds calories to nearest 5kcal
 */
export function roundCalories(calories: number): number {
  return applyRoundingRules(calories, 5);
}

/**
 * Validates that a food name follows naming conventions
 * - lowercase only
 * - no brand names
 * - generic descriptive names
 */
export function validateFoodName(name: string): boolean {
  // Check if lowercase
  if (name !== name.toLowerCase()) {
    return false;
  }
  
  // Check for common brand indicators (basic check)
  const brandIndicators = ['®', '™', 'brand', 'co.', 'inc.', 'ltd.'];
  const lowerName = name.toLowerCase();
  
  return !brandIndicators.some(indicator => lowerName.includes(indicator));
}

/**
 * Type guard to check if data is a valid AnalyzeRequest
 */
export function isAnalyzeRequest(data: unknown): data is AnalyzeRequest {
  try {
    AnalyzeRequestSchema.parse(data);
    return true;
  } catch {
    return false;
  }
}

/**
 * Type guard to check if data is a valid AnalyzeResponse
 */
export function isAnalyzeResponse(data: unknown): data is AnalyzeResponse {
  try {
    AnalyzeResponseSchema.parse(data);
    return true;
  } catch {
    return false;
  }
}

// =============================================================================
// ERROR TYPES
// =============================================================================

/**
 * Custom error for validation failures
 */
export class ValidationError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Custom error for mathematical inconsistency
 */
export class MathematicalConsistencyError extends Error {
  constructor(message: string = 'Individual values do not sum to totals') {
    super(message);
    this.name = 'MathematicalConsistencyError';
  }
}

// =============================================================================
// UTILITY TYPES
// =============================================================================

/**
 * Utility type for partial food item (used during processing)
 */
export type PartialFoodItem = Partial<FoodItem> & {
  name: string;
};

/**
 * Utility type for API error responses
 */
export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
  details?: unknown;
}

/**
 * Utility type for demo mode configuration
 */
export interface DemoConfig {
  enabled: boolean;
  responseDelay?: number;
  mockDataPath?: string;
}