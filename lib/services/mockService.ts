import { AnalyzeResponse, validateAnalyzeResponse, validateMathematicalConsistency } from '../../types/index';

/**
 * Mock Data Service for Demo Mode
 * 
 * Provides predefined food analysis responses for offline demonstrations
 * All responses conform to the FoodAnalysisSpec v0 schema and rounding rules
 */

// =============================================================================
// PREDEFINED MOCK RESPONSES
// =============================================================================

/**
 * Simple dish: Apple (single component)
 */
const MOCK_APPLE: AnalyzeResponse = {
  items: [
    {
      name: "apple",
      portion_grams: 150,
      calories_kcal: 80,
      macros: {
        protein_g: 0,
        carbs_g: 21,
        fat_g: 0
      },
      confidence: 0.95
    }
  ],
  total: {
    calories_kcal: 80,
    macros: {
      protein_g: 0,
      carbs_g: 21,
      fat_g: 0
    }
  },
  assumptions: [
    "Estimated medium-sized apple (150g)",
    "Skin included in analysis"
  ],
  notes: "Single fruit identified with high confidence",
  processingTime: 45
};

/**
 * Complex meal: Pasta with tomato sauce and cheese (3 components)
 */
const MOCK_PASTA_MEAL: AnalyzeResponse = {
  items: [
    {
      name: "pasta",
      portion_grams: 100,
      calories_kcal: 155,
      macros: {
        protein_g: 5,
        carbs_g: 31,
        fat_g: 1
      },
      confidence: 0.90
    },
    {
      name: "tomato sauce",
      portion_grams: 80,
      calories_kcal: 25,
      macros: {
        protein_g: 1,
        carbs_g: 6,
        fat_g: 0
      },
      confidence: 0.85
    },
    {
      name: "parmesan cheese",
      portion_grams: 15,
      calories_kcal: 60,
      macros: {
        protein_g: 5,
        carbs_g: 0,
        fat_g: 4
      },
      confidence: 0.80
    }
  ],
  total: {
    calories_kcal: 240,
    macros: {
      protein_g: 11,
      carbs_g: 37,
      fat_g: 5
    }
  },
  assumptions: [
    "Standard pasta portion (100g cooked)",
    "Homemade tomato sauce estimated",
    "Grated parmesan cheese on top"
  ],
  notes: "Classic pasta dish with three main components identified",
  processingTime: 65
};

/**
 * Salad: Mixed green salad with vegetables (4 components)
 */
const MOCK_SALAD: AnalyzeResponse = {
  items: [
    {
      name: "mixed greens",
      portion_grams: 60,
      calories_kcal: 10,
      macros: {
        protein_g: 1,
        carbs_g: 2,
        fat_g: 0
      },
      confidence: 0.85
    },
    {
      name: "cherry tomatoes",
      portion_grams: 50,
      calories_kcal: 10,
      macros: {
        protein_g: 1,
        carbs_g: 2,
        fat_g: 0
      },
      confidence: 0.90
    },
    {
      name: "cucumber",
      portion_grams: 40,
      calories_kcal: 5,
      macros: {
        protein_g: 0,
        carbs_g: 1,
        fat_g: 0
      },
      confidence: 0.88
    },
    {
      name: "olive oil dressing",
      portion_grams: 10,
      calories_kcal: 85,
      macros: {
        protein_g: 0,
        carbs_g: 0,
        fat_g: 10
      },
      confidence: 0.75
    }
  ],
  total: {
    calories_kcal: 110,
    macros: {
      protein_g: 2,
      carbs_g: 5,
      fat_g: 10
    }
  },
  assumptions: [
    "Standard salad bowl portion",
    "Light olive oil dressing applied",
    "Fresh vegetables assumed"
  ],
  notes: "Healthy mixed salad with light dressing",
  processingTime: 55
};

/**
 * Protein dish: Grilled chicken breast with rice (2 components)
 */
const MOCK_CHICKEN_RICE: AnalyzeResponse = {
  items: [
    {
      name: "grilled chicken breast",
      portion_grams: 120,
      calories_kcal: 200,
      macros: {
        protein_g: 37,
        carbs_g: 0,
        fat_g: 4
      },
      confidence: 0.92
    },
    {
      name: "white rice",
      portion_grams: 80,
      calories_kcal: 105,
      macros: {
        protein_g: 2,
        carbs_g: 23,
        fat_g: 0
      },
      confidence: 0.88
    }
  ],
  total: {
    calories_kcal: 305,
    macros: {
      protein_g: 39,
      carbs_g: 23,
      fat_g: 4
    }
  },
  assumptions: [
    "Skinless chicken breast, grilled without oil",
    "Plain white rice, cooked portion"
  ],
  notes: "High-protein meal with balanced macronutrients",
  processingTime: 50
};

/**
 * Breakfast: Oatmeal with banana and nuts (3 components)
 */
const MOCK_OATMEAL: AnalyzeResponse = {
  items: [
    {
      name: "oatmeal",
      portion_grams: 80,
      calories_kcal: 155,
      macros: {
        protein_g: 5,
        carbs_g: 28,
        fat_g: 3
      },
      confidence: 0.90
    },
    {
      name: "banana slices",
      portion_grams: 60,
      calories_kcal: 55,
      macros: {
        protein_g: 1,
        carbs_g: 14,
        fat_g: 0
      },
      confidence: 0.95
    },
    {
      name: "mixed nuts",
      portion_grams: 15,
      calories_kcal: 90,
      macros: {
        protein_g: 3,
        carbs_g: 3,
        fat_g: 8
      },
      confidence: 0.80
    }
  ],
  total: {
    calories_kcal: 300,
    macros: {
      protein_g: 9,
      carbs_g: 45,
      fat_g: 11
    }
  },
  assumptions: [
    "Cooked oatmeal with water",
    "Half medium banana sliced",
    "Mixed nuts topping estimated"
  ],
  notes: "Nutritious breakfast bowl with fiber and healthy fats",
  processingTime: 40
};

/**
 * Sandwich: Turkey sandwich (4 components)
 */
const MOCK_SANDWICH: AnalyzeResponse = {
  items: [
    {
      name: "whole wheat bread",
      portion_grams: 60,
      calories_kcal: 160,
      macros: {
        protein_g: 6,
        carbs_g: 30,
        fat_g: 2
      },
      confidence: 0.85
    },
    {
      name: "turkey slices",
      portion_grams: 50,
      calories_kcal: 55,
      macros: {
        protein_g: 11,
        carbs_g: 0,
        fat_g: 1
      },
      confidence: 0.90
    },
    {
      name: "lettuce",
      portion_grams: 20,
      calories_kcal: 5,
      macros: {
        protein_g: 0,
        carbs_g: 1,
        fat_g: 0
      },
      confidence: 0.95
    },
    {
      name: "mayonnaise",
      portion_grams: 10,
      calories_kcal: 70,
      macros: {
        protein_g: 0,
        carbs_g: 0,
        fat_g: 8
      },
      confidence: 0.75
    }
  ],
  total: {
    calories_kcal: 290,
    macros: {
      protein_g: 17,
      carbs_g: 31,
      fat_g: 11
    }
  },
  assumptions: [
    "Two slices whole wheat bread",
    "Lean turkey deli meat",
    "Light mayonnaise spread"
  ],
  notes: "Classic deli sandwich with balanced nutrition",
  processingTime: 60
};

// =============================================================================
// MOCK RESPONSE COLLECTION
// =============================================================================

/**
 * Collection of all predefined mock responses
 */
const MOCK_RESPONSES: AnalyzeResponse[] = [
  MOCK_APPLE,
  MOCK_PASTA_MEAL,
  MOCK_SALAD,
  MOCK_CHICKEN_RICE,
  MOCK_OATMEAL,
  MOCK_SANDWICH
];

// =============================================================================
// SERVICE FUNCTIONS
// =============================================================================

/**
 * Returns a random mock analysis response for demo mode
 * Ensures response time is under 100ms as required
 */
export function getRandomAnalysis(): AnalyzeResponse {
  const startTime = Date.now();
  
  // Select random response
  const randomIndex = Math.floor(Math.random() * MOCK_RESPONSES.length);
  const response = MOCK_RESPONSES[randomIndex];
  
  // Calculate processing time (should be < 100ms, minimum 1ms for schema validation)
  const processingTime = Math.max(1, Date.now() - startTime);
  
  // Return response with actual processing time
  return {
    ...response,
    processingTime
  };
}

/**
 * Returns a specific mock analysis based on a simple hash of the image data
 * This provides consistent responses for the same image in demo mode
 */
export function getAnalysisForImage(imageData: string): AnalyzeResponse {
  const startTime = Date.now();
  
  // Simple hash function to get consistent response for same image
  let hash = 0;
  for (let i = 0; i < Math.min(imageData.length, 100); i++) {
    const char = imageData.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  
  // Use hash to select response consistently
  const index = Math.abs(hash) % MOCK_RESPONSES.length;
  const response = MOCK_RESPONSES[index];
  
  // Ensure processing time is at least 1ms for schema validation
  const processingTime = Math.max(1, Date.now() - startTime);
  
  return {
    ...response,
    processingTime
  };
}

/**
 * Gets all available mock responses (useful for testing)
 */
export function getAllMockResponses(): AnalyzeResponse[] {
  return [...MOCK_RESPONSES];
}

/**
 * Gets a specific mock response by name (useful for testing specific scenarios)
 */
export function getMockResponseByName(name: string): AnalyzeResponse | null {
  const responseMap: Record<string, AnalyzeResponse> = {
    'apple': MOCK_APPLE,
    'pasta': MOCK_PASTA_MEAL,
    'salad': MOCK_SALAD,
    'chicken': MOCK_CHICKEN_RICE,
    'oatmeal': MOCK_OATMEAL,
    'sandwich': MOCK_SANDWICH
  };
  
  return responseMap[name.toLowerCase()] || null;
}

/**
 * Validates that all mock responses conform to the schema
 * This function is used internally and in tests to ensure data integrity
 */
export function validateAllMockResponses(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  for (let i = 0; i < MOCK_RESPONSES.length; i++) {
    const response = MOCK_RESPONSES[i];
    
    try {
      // Validate against schema
      validateAnalyzeResponse(response);
      
      // Validate mathematical consistency
      if (!validateMathematicalConsistency(response)) {
        errors.push(`Mock response ${i}: Mathematical inconsistency - totals don't match sum of items`);
      }
      
      // Validate rounding rules
      for (const item of response.items) {
        if (item.portion_grams % 5 !== 0) {
          errors.push(`Mock response ${i}: Item "${item.name}" portion not rounded to 5g`);
        }
        if (item.calories_kcal % 5 !== 0) {
          errors.push(`Mock response ${i}: Item "${item.name}" calories not rounded to 5kcal`);
        }
      }
      
    } catch (error) {
      errors.push(`Mock response ${i}: Schema validation failed - ${error}`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

// =============================================================================
// DEMO MODE UTILITIES
// =============================================================================

/**
 * Simulates processing delay for more realistic demo experience
 * Adds a small random delay while keeping under 100ms requirement
 */
export async function getRandomAnalysisWithDelay(): Promise<AnalyzeResponse> {
  // Add realistic delay (20-80ms) while staying under 100ms requirement
  const delay = Math.floor(Math.random() * 60) + 20;
  
  await new Promise(resolve => setTimeout(resolve, delay));
  
  return getRandomAnalysis();
}

/**
 * Gets mock response with custom assumptions for demo scenarios
 */
export function getMockResponseWithCustomAssumptions(
  baseName: string,
  customAssumptions: string[]
): AnalyzeResponse | null {
  const baseResponse = getMockResponseByName(baseName);
  
  if (!baseResponse) {
    return null;
  }
  
  return {
    ...baseResponse,
    assumptions: customAssumptions,
    notes: `${baseResponse.notes} (Demo mode with custom assumptions)`
  };
}

// =============================================================================
// EXPORTS
// =============================================================================

export default {
  getRandomAnalysis,
  getAnalysisForImage,
  getAllMockResponses,
  getMockResponseByName,
  validateAllMockResponses,
  getRandomAnalysisWithDelay,
  getMockResponseWithCustomAssumptions
};