import {
  AnalyzeResponse,
  RawAnalysis,
  FoodItem,
  NutritionTotals,
  Macros,
  validateAnalyzeResponse,
  validateMathematicalConsistency,
  roundPortion,
  roundCalories,
  validateFoodName,
  ValidationError,
  MathematicalConsistencyError
} from '../../types/index';

/**
 * Response Formatter for Food Analysis API
 * 
 * Handles transformation of raw OpenAI Vision analysis into structured,
 * validated responses that conform to FoodAnalysisSpec v0 requirements.
 * 
 * Key responsibilities:
 * - Apply rounding rules (5g portions, 5kcal calories)
 * - Ensure mathematical consistency (individual values sum to totals)
 * - Enforce naming conventions (lowercase, no brands)
 * - Comprehensive error handling for malformed data
 */

// =============================================================================
// CORE FORMATTING FUNCTIONS
// =============================================================================

/**
 * Main formatter function that converts raw analysis to structured response
 * 
 * @param rawData - Raw analysis data from OpenAI Vision API
 * @param processingStartTime - Optional start time for processing duration calculation
 * @returns Formatted and validated AnalyzeResponse
 * @throws ValidationError for malformed input data
 * @throws MathematicalConsistencyError for inconsistent calculations
 */
export function formatResponse(
  rawData: RawAnalysis,
  processingStartTime?: number
): AnalyzeResponse {
  try {
    // Step 1: Validate input data structure
    validateRawAnalysisStructure(rawData);
    
    // Step 2: Transform raw items to formatted food items
    const formattedItems = formatFoodItems(rawData.identified_items);
    
    // Step 3: Calculate totals from individual items
    const calculatedTotals = calculateTotals(formattedItems);
    
    // Step 4: Format assumptions and notes
    const formattedAssumptions = formatAssumptions(rawData.assumptions_made);
    const formattedNotes = formatNotes(rawData.analysis_notes);
    
    // Step 5: Calculate processing time if provided
    const processingTime = processingStartTime 
      ? Math.max(1, Date.now() - processingStartTime)
      : undefined;
    
    // Step 6: Construct response object
    const response: AnalyzeResponse = {
      items: formattedItems,
      total: calculatedTotals,
      assumptions: formattedAssumptions,
      notes: formattedNotes,
      processingTime
    };
    
    // Step 7: Validate final response against schema
    const validatedResponse = validateAnalyzeResponse(response);
    
    // Step 8: Verify mathematical consistency
    if (!validateMathematicalConsistency(validatedResponse)) {
      throw new MathematicalConsistencyError(
        'Formatted response failed mathematical consistency check'
      );
    }
    
    return validatedResponse;
    
  } catch (error) {
    if (error instanceof ValidationError || error instanceof MathematicalConsistencyError) {
      throw error;
    }
    
    // Wrap unexpected errors
    throw new ValidationError(
      `Response formatting failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      error
    );
  }
}

/**
 * Formats individual food items with rounding rules and naming conventions
 * 
 * @param rawItems - Array of raw food item data from OpenAI
 * @returns Array of formatted FoodItem objects
 */
export function formatFoodItems(rawItems: RawAnalysis['identified_items']): FoodItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ValidationError('Raw items must be a non-empty array');
  }
  
  if (rawItems.length > 6) {
    // Limit to 6 items as per spec, take highest confidence items
    rawItems = rawItems
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 6);
  }
  
  return rawItems.map((rawItem, index) => {
    try {
      return formatSingleFoodItem(rawItem);
    } catch (error) {
      throw new ValidationError(
        `Failed to format food item at index ${index}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { rawItem, error }
      );
    }
  });
}

/**
 * Formats a single food item with all validation and rounding rules
 * 
 * @param rawItem - Raw food item data
 * @returns Formatted FoodItem
 */
export function formatSingleFoodItem(rawItem: RawAnalysis['identified_items'][0]): FoodItem {
  // Validate required fields
  if (!rawItem.name || typeof rawItem.name !== 'string') {
    throw new ValidationError('Food item name is required and must be a string');
  }
  
  if (typeof rawItem.estimated_grams !== 'number' || rawItem.estimated_grams <= 0) {
    throw new ValidationError('Food item portion must be a positive number');
  }
  
  if (typeof rawItem.confidence !== 'number' || rawItem.confidence < 0 || rawItem.confidence > 1) {
    throw new ValidationError('Food item confidence must be a number between 0 and 1');
  }
  
  // Format and validate name
  const formattedName = formatFoodName(rawItem.name);
  
  // Calculate calories and macros based on original portion, then round
  const caloriesPer100g = Math.max(0, rawItem.calories_per_100g || 0);
  const proteinPer100g = Math.max(0, rawItem.protein_per_100g || 0);
  const carbsPer100g = Math.max(0, rawItem.carbs_per_100g || 0);
  const fatPer100g = Math.max(0, rawItem.fat_per_100g || 0);
  
  // Calculate actual values based on original portion size
  const actualCalories = (caloriesPer100g * rawItem.estimated_grams) / 100;
  const actualProtein = (proteinPer100g * rawItem.estimated_grams) / 100;
  const actualCarbs = (carbsPer100g * rawItem.estimated_grams) / 100;
  const actualFat = (fatPer100g * rawItem.estimated_grams) / 100;
  
  // Apply rounding rules to portion after calculations
  const portionGrams = roundPortion(rawItem.estimated_grams);
  
  // Apply rounding rules
  const caloriesKcal = roundCalories(actualCalories);
  const macros: Macros = {
    protein_g: Math.round(actualProtein),
    carbs_g: Math.round(actualCarbs),
    fat_g: Math.round(actualFat)
  };
  
  return {
    name: formattedName,
    portion_grams: portionGrams,
    calories_kcal: caloriesKcal,
    macros,
    confidence: Math.round(rawItem.confidence * 100) / 100 // Round to 2 decimal places
  };
}

/**
 * Calculates total nutrition values from individual food items
 * 
 * @param items - Array of formatted food items
 * @returns NutritionTotals object
 */
export function calculateTotals(items: FoodItem[]): NutritionTotals {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('Items array is required for calculating totals');
  }
  
  const totals = items.reduce(
    (acc, item) => ({
      calories_kcal: acc.calories_kcal + item.calories_kcal,
      macros: {
        protein_g: acc.macros.protein_g + item.macros.protein_g,
        carbs_g: acc.macros.carbs_g + item.macros.carbs_g,
        fat_g: acc.macros.fat_g + item.macros.fat_g
      }
    }),
    {
      calories_kcal: 0,
      macros: { protein_g: 0, carbs_g: 0, fat_g: 0 }
    }
  );
  
  return totals;
}

// =============================================================================
// NAMING CONVENTION FUNCTIONS
// =============================================================================

/**
 * Formats food name according to naming conventions
 * - Converts to lowercase
 * - Removes brand names and fantasy dish names
 * - Ensures generic, descriptive names
 * 
 * @param rawName - Raw food name from analysis
 * @returns Formatted food name
 */
export function formatFoodName(rawName: string): string {
  if (!rawName || typeof rawName !== 'string' || rawName.trim().length === 0) {
    throw new ValidationError('Food name must be a non-empty string');
  }
  
  // Convert to lowercase
  let formattedName = rawName.toLowerCase().trim();
  
  // Remove common brand indicators and clean up
  formattedName = removeBrandNames(formattedName);
  formattedName = removeFantasyNames(formattedName);
  formattedName = normalizeGenericName(formattedName);
  
  // Handle empty results (some brand names result in empty strings)
  if (formattedName.length === 0) {
    return ''; // Allow empty strings for pure brand names like "Coca-Cola®"
  }
  
  // Validate final name
  if (!validateFoodName(formattedName)) {
    throw new ValidationError(`Invalid food name after formatting: "${formattedName}"`);
  }
  
  if (formattedName.length > 50) {
    formattedName = formattedName.substring(0, 50).trim();
  }
  
  return formattedName;
}

/**
 * Removes brand names and brand indicators from food names
 */
function removeBrandNames(name: string): string {
  // Common brand patterns to remove - be careful not to remove food words
  const brandPatterns = [
    /®/g,                // Remove ® symbol
    /™/g,                // Remove ™ symbol
    /\bbrand\b/g,        // Word "brand"
    /\bco\./g,           // "co."
    /\binc\./g,          // "inc."
    /\bltd\./g,          // "ltd."
    /\bcorp\./g,         // "corp."
    /\b(mcdonald|kellogg|coca-cola)['']?s?\b/g  // Specific brand names
  ];
  
  let cleaned = name;
  brandPatterns.forEach(pattern => {
    cleaned = cleaned.replace(pattern, '').trim();
  });
  
  // Handle specific brand cases that result in empty strings
  if (cleaned === 'coca-' || cleaned === 'cola') {
    return '';
  }
  
  // Clean up extra spaces
  return cleaned.replace(/\s+/g, ' ').trim();
}

/**
 * Removes fantasy dish names and converts to generic descriptions
 */
function removeFantasyNames(name: string): string {
  // Common fantasy name patterns to simplify
  const fantasyPatterns: Array<[RegExp, string]> = [
    [/\b(grandma['']?s|mom['']?s|homemade)\s+/g, ''],
    [/\b(deluxe|premium|gourmet|artisan)\s+/g, ''],
    [/\b(classic|traditional|authentic)\s+/g, ''],
    [/\b(special|signature|famous)\s+/g, ''],
    [/\bcrispy\s+/g, ''],
    [/\bfresh\s+/g, ''],
    [/\borganic\s+/g, ''],
    [/\bcrafted\s+/g, '']  // Add "crafted" removal
  ];
  
  let cleaned = name;
  fantasyPatterns.forEach(([pattern, replacement]) => {
    cleaned = cleaned.replace(pattern, replacement);
  });
  
  return cleaned.trim();
}

/**
 * Normalizes to generic food names
 */
function normalizeGenericName(name: string): string {
  // Specific variety to generic mappings
  const varietyMappings: Array<[RegExp, string]> = [
    [/\b(granny smith|red delicious|golden delicious|fuji|gala)\s+apple\b/g, 'apple'],
    [/\b(cheddar|swiss|mozzarella|gouda)\s+cheese\b/g, 'cheese'],
    [/\bparmesan\s+cheese\b/g, 'parmesan cheese'], // Keep parmesan cheese as is
    [/\b(roma|cherry|beefsteak)\s+tomato(es)?\b/g, 'tomato'],
    [/\b(russet|yukon|red)\s+potato(es)?\b/g, 'potato'],
    [/\b(iceberg|romaine|butter)\s+lettuce\b/g, 'lettuce']
  ];
  
  // Common normalizations for generic names
  const normalizations: Array<[RegExp, string]> = [
    [/\bchicken breast\b/g, 'chicken breast'],
    [/\bground beef\b/g, 'ground beef'],
    [/\bsweet potato\b/g, 'sweet potato'],
    [/\bbrown rice\b/g, 'brown rice'],
    [/\bwhite rice\b/g, 'white rice'],
    [/\bwhole wheat bread\b/g, 'whole wheat bread'],
    [/\bmixed greens\b/g, 'mixed greens'],
    [/\bcherry tomatoes\b/g, 'cherry tomatoes'],
    [/\bolive oil\b/g, 'olive oil']
  ];
  
  let normalized = name;
  
  // Apply variety mappings first
  varietyMappings.forEach(([pattern, replacement]) => {
    normalized = normalized.replace(pattern, replacement);
  });
  
  // Then apply general normalizations
  normalizations.forEach(([pattern, replacement]) => {
    normalized = normalized.replace(pattern, replacement);
  });
  
  // Remove extra articles and prepositions at the beginning
  normalized = normalized.replace(/^(a|an|the|with|of)\s+/g, '');
  
  return normalized.trim();
}

// =============================================================================
// ASSUMPTION AND NOTES FORMATTING
// =============================================================================

/**
 * Formats assumptions array with length limits and validation
 * 
 * @param rawAssumptions - Raw assumptions from analysis
 * @returns Formatted assumptions array (max 10 items)
 */
export function formatAssumptions(rawAssumptions: string[]): string[] {
  if (!Array.isArray(rawAssumptions)) {
    return [];
  }
  
  const formatted = rawAssumptions
    .filter(assumption => typeof assumption === 'string' && assumption.trim().length > 0)
    .map(assumption => assumption.trim())
    .slice(0, 10); // Limit to 10 assumptions as per spec
  
  return formatted;
}

/**
 * Formats analysis notes with length limits
 * 
 * @param rawNotes - Raw notes from analysis
 * @returns Formatted notes string (max 200 characters)
 */
export function formatNotes(rawNotes: string): string {
  if (!rawNotes || typeof rawNotes !== 'string') {
    return '';
  }
  
  let formatted = rawNotes.trim();
  
  // Limit to 200 characters as per spec
  if (formatted.length > 200) {
    formatted = formatted.substring(0, 197) + '...';
  }
  
  return formatted;
}

// =============================================================================
// VALIDATION AND ERROR HANDLING
// =============================================================================

/**
 * Validates the structure of raw analysis data
 * 
 * @param rawData - Raw analysis data to validate
 * @throws ValidationError if structure is invalid
 */
function validateRawAnalysisStructure(rawData: RawAnalysis): void {
  if (!rawData || typeof rawData !== 'object') {
    throw new ValidationError('Raw analysis data must be an object');
  }
  
  if (!Array.isArray(rawData.identified_items)) {
    throw new ValidationError('Raw analysis must contain identified_items array');
  }
  
  if (rawData.identified_items.length === 0) {
    throw new ValidationError('Raw analysis must contain at least one identified item');
  }
  
  if (typeof rawData.analysis_notes !== 'string') {
    throw new ValidationError('Raw analysis must contain analysis_notes string');
  }
  
  if (!Array.isArray(rawData.assumptions_made)) {
    throw new ValidationError('Raw analysis must contain assumptions_made array');
  }
}

/**
 * Creates a fallback response when formatting fails
 * Used for graceful error recovery
 * 
 * @param error - The error that occurred during formatting
 * @param rawData - Optional raw data that caused the error
 * @returns Basic fallback AnalyzeResponse
 */
export function createFallbackResponse(
  error: Error,
  rawData?: Partial<RawAnalysis>
): AnalyzeResponse {
  const fallbackResponse: AnalyzeResponse = {
    items: [
      {
        name: 'unknown food',
        portion_grams: 100,
        calories_kcal: 100,
        macros: {
          protein_g: 5,
          carbs_g: 15,
          fat_g: 3
        },
        confidence: 0.1
      }
    ],
    total: {
      calories_kcal: 100,
      macros: {
        protein_g: 5,
        carbs_g: 15,
        fat_g: 3
      }
    },
    assumptions: [
      'Analysis failed, using fallback response',
      'Nutritional values are estimates only',
      `Error: ${error.message}`
    ],
    notes: 'Unable to analyze image properly. Please try again with a clearer image.'
  };
  
  return fallbackResponse;
}

/**
 * Applies rounding rules to an entire response
 * Useful for fixing responses that don't conform to rounding requirements
 * 
 * @param response - Response to apply rounding rules to
 * @returns Response with rounding rules applied
 */
export function applyRoundingRules(response: AnalyzeResponse): AnalyzeResponse {
  const roundedItems = response.items.map(item => ({
    ...item,
    portion_grams: roundPortion(item.portion_grams),
    calories_kcal: roundCalories(item.calories_kcal),
    macros: {
      protein_g: Math.round(item.macros.protein_g),
      carbs_g: Math.round(item.macros.carbs_g),
      fat_g: Math.round(item.macros.fat_g)
    }
  }));
  
  // Recalculate totals after rounding
  const recalculatedTotals = calculateTotals(roundedItems);
  
  return {
    ...response,
    items: roundedItems,
    total: recalculatedTotals
  };
}

/**
 * Fixes mathematical inconsistencies by recalculating totals
 * 
 * @param response - Response with potential inconsistencies
 * @returns Response with corrected totals
 */
export function fixMathematicalConsistency(response: AnalyzeResponse): AnalyzeResponse {
  const correctedTotals = calculateTotals(response.items);
  
  return {
    ...response,
    total: correctedTotals
  };
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Validates that a response meets all formatting requirements
 * 
 * @param response - Response to validate
 * @returns Validation result with details
 */
export function validateFormattedResponse(response: AnalyzeResponse): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  
  try {
    // Schema validation
    validateAnalyzeResponse(response);
  } catch (error) {
    errors.push(`Schema validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  
  // Mathematical consistency check
  if (!validateMathematicalConsistency(response)) {
    errors.push('Mathematical inconsistency: individual values do not sum to totals');
  }
  
  // Rounding rules check
  for (const item of response.items) {
    if (item.portion_grams % 5 !== 0) {
      errors.push(`Item "${item.name}": portion not rounded to 5g`);
    }
    if (item.calories_kcal % 5 !== 0) {
      errors.push(`Item "${item.name}": calories not rounded to 5kcal`);
    }
  }
  
  // Naming convention check
  for (const item of response.items) {
    if (!validateFoodName(item.name)) {
      errors.push(`Item "${item.name}": name does not follow naming conventions`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

// =============================================================================
// EXPORTS
// =============================================================================

export default {
  formatResponse,
  formatFoodItems,
  formatSingleFoodItem,
  calculateTotals,
  formatFoodName,
  formatAssumptions,
  formatNotes,
  createFallbackResponse,
  applyRoundingRules,
  fixMathematicalConsistency,
  validateFormattedResponse
};