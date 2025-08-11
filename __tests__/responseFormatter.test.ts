import {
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
} from '../lib/utils/responseFormatter';

import {
  RawAnalysis,
  FoodItem,
  AnalyzeResponse,
  ValidationError,
  MathematicalConsistencyError
} from '../types/index';

// =============================================================================
// TEST DATA
// =============================================================================

const mockRawAnalysis: RawAnalysis = {
  identified_items: [
    {
      name: 'Granny Smith Apple',
      estimated_grams: 152,
      calories_per_100g: 52,
      protein_per_100g: 0.3,
      carbs_per_100g: 14,
      fat_per_100g: 0.2,
      confidence: 0.95
    },
    {
      name: 'Organic Peanut Butter',
      estimated_grams: 18,
      calories_per_100g: 588,
      protein_per_100g: 25,
      carbs_per_100g: 20,
      fat_per_100g: 50,
      confidence: 0.88
    }
  ],
  analysis_notes: 'Apple with peanut butter spread identified',
  assumptions_made: [
    'Medium-sized apple estimated',
    'Thin layer of peanut butter applied'
  ]
};

const mockComplexRawAnalysis: RawAnalysis = {
  identified_items: [
    {
      name: "Mom's Famous Pasta",
      estimated_grams: 103,
      calories_per_100g: 155,
      protein_per_100g: 5,
      carbs_per_100g: 31,
      fat_per_100g: 1,
      confidence: 0.90
    },
    {
      name: 'Premium Tomato Sauce',
      estimated_grams: 77,
      calories_per_100g: 29,
      protein_per_100g: 1.6,
      carbs_per_100g: 7,
      fat_per_100g: 0.2,
      confidence: 0.85
    },
    {
      name: 'Artisan Parmesan Cheese®',
      estimated_grams: 13,
      calories_per_100g: 431,
      protein_per_100g: 38,
      carbs_per_100g: 4,
      fat_per_100g: 29,
      confidence: 0.80
    }
  ],
  analysis_notes: 'Classic Italian pasta dish with three main components identified in the image',
  assumptions_made: [
    'Standard pasta portion estimated',
    'Homemade tomato sauce assumed',
    'Grated parmesan cheese on top'
  ]
};

// =============================================================================
// MAIN FORMATTING FUNCTION TESTS
// =============================================================================

describe('formatResponse', () => {
  it('should format a complete raw analysis correctly', () => {
    const result = formatResponse(mockRawAnalysis);
    
    expect(result.items).toHaveLength(2);
    expect(result.items[0].name).toBe('apple');
    expect(result.items[0].portion_grams).toBe(150); // Rounded from 152
    expect(result.items[0].calories_kcal).toBe(80); // Rounded from 79.04
    expect(result.items[1].name).toBe('peanut butter');
    expect(result.total.calories_kcal).toBe(185); // Sum of individual items
    expect(result.assumptions).toHaveLength(2);
    expect(result.notes).toBe('Apple with peanut butter spread identified');
  });

  it('should include processing time when start time provided', () => {
    const startTime = Date.now() - 100;
    const result = formatResponse(mockRawAnalysis, startTime);
    
    expect(result.processingTime).toBeGreaterThan(0);
    expect(result.processingTime).toBeLessThan(1000);
  });

  it('should throw ValidationError for invalid raw data', () => {
    const invalidRawData = {
      identified_items: [],
      analysis_notes: 'test',
      assumptions_made: []
    } as RawAnalysis;

    expect(() => formatResponse(invalidRawData)).toThrow(ValidationError);
  });

  it('should throw ValidationError for missing required fields', () => {
    const invalidRawData = {
      identified_items: [mockRawAnalysis.identified_items[0]]
      // Missing analysis_notes and assumptions_made
    } as any;

    expect(() => formatResponse(invalidRawData)).toThrow(ValidationError);
  });

  it('should handle complex meals with brand name removal', () => {
    const result = formatResponse(mockComplexRawAnalysis);
    
    expect(result.items).toHaveLength(3);
    expect(result.items[0].name).toBe('pasta'); // "Mom's Famous Pasta" -> "pasta"
    expect(result.items[1].name).toBe('tomato sauce'); // "Premium Tomato Sauce" -> "tomato sauce"
    expect(result.items[2].name).toBe('parmesan cheese'); // "Artisan Parmesan Cheese®" -> "parmesan cheese"
  });

  it('should limit to 6 items maximum', () => {
    const manyItemsRawAnalysis: RawAnalysis = {
      ...mockRawAnalysis,
      identified_items: Array(8).fill(mockRawAnalysis.identified_items[0])
    };

    const result = formatResponse(manyItemsRawAnalysis);
    expect(result.items).toHaveLength(6);
  });
});

// =============================================================================
// FOOD ITEMS FORMATTING TESTS
// =============================================================================

describe('formatFoodItems', () => {
  it('should format multiple food items correctly', () => {
    const result = formatFoodItems(mockRawAnalysis.identified_items);
    
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe('apple');
    expect(result[1].name).toBe('peanut butter');
  });

  it('should throw error for empty array', () => {
    expect(() => formatFoodItems([])).toThrow(ValidationError);
  });

  it('should throw error for non-array input', () => {
    expect(() => formatFoodItems(null as any)).toThrow(ValidationError);
  });

  it('should sort by confidence and limit to 6 items', () => {
    const manyItems = Array(8).fill(null).map((_, i) => ({
      ...mockRawAnalysis.identified_items[0],
      name: `item${i}`,
      confidence: 0.1 + (i * 0.1) // Increasing confidence
    }));

    const result = formatFoodItems(manyItems);
    expect(result).toHaveLength(6);
    // Should keep highest confidence items
    expect(result[0].confidence).toBeGreaterThan(result[5].confidence);
  });
});

describe('formatSingleFoodItem', () => {
  const validRawItem = mockRawAnalysis.identified_items[0];

  it('should format a single food item correctly', () => {
    const result = formatSingleFoodItem(validRawItem);
    
    expect(result.name).toBe('apple');
    expect(result.portion_grams).toBe(150); // Rounded from 152
    expect(result.calories_kcal).toBe(80); // Calculated and rounded
    expect(result.macros.protein_g).toBe(0); // Rounded from 0.456
    expect(result.macros.carbs_g).toBe(21); // Rounded from 21.28
    expect(result.macros.fat_g).toBe(0); // Rounded from 0.304
    expect(result.confidence).toBe(0.95);
  });

  it('should apply rounding rules correctly', () => {
    const itemWith123g = {
      ...validRawItem,
      estimated_grams: 123 // Should round to 125
    };

    const result = formatSingleFoodItem(itemWith123g);
    expect(result.portion_grams).toBe(125);
  });

  it('should throw error for missing name', () => {
    const invalidItem = {
      ...validRawItem,
      name: ''
    };

    expect(() => formatSingleFoodItem(invalidItem)).toThrow(ValidationError);
  });

  it('should throw error for invalid portion', () => {
    const invalidItem = {
      ...validRawItem,
      estimated_grams: -10
    };

    expect(() => formatSingleFoodItem(invalidItem)).toThrow(ValidationError);
  });

  it('should throw error for invalid confidence', () => {
    const invalidItem = {
      ...validRawItem,
      confidence: 1.5
    };

    expect(() => formatSingleFoodItem(invalidItem)).toThrow(ValidationError);
  });

  it('should handle zero nutritional values', () => {
    const zeroNutritionItem = {
      ...validRawItem,
      calories_per_100g: 0,
      protein_per_100g: 0,
      carbs_per_100g: 0,
      fat_per_100g: 0
    };

    const result = formatSingleFoodItem(zeroNutritionItem);
    expect(result.calories_kcal).toBe(0);
    expect(result.macros.protein_g).toBe(0);
    expect(result.macros.carbs_g).toBe(0);
    expect(result.macros.fat_g).toBe(0);
  });
});

// =============================================================================
// CALCULATION TESTS
// =============================================================================

describe('calculateTotals', () => {
  const mockItems: FoodItem[] = [
    {
      name: 'apple',
      portion_grams: 150,
      calories_kcal: 80,
      macros: { protein_g: 0, carbs_g: 21, fat_g: 0 },
      confidence: 0.95
    },
    {
      name: 'peanut butter',
      portion_grams: 20,
      calories_kcal: 105,
      macros: { protein_g: 5, carbs_g: 4, fat_g: 9 },
      confidence: 0.88
    }
  ];

  it('should calculate totals correctly', () => {
    const result = calculateTotals(mockItems);
    
    expect(result.calories_kcal).toBe(185);
    expect(result.macros.protein_g).toBe(5);
    expect(result.macros.carbs_g).toBe(25);
    expect(result.macros.fat_g).toBe(9);
  });

  it('should handle single item', () => {
    const result = calculateTotals([mockItems[0]]);
    
    expect(result.calories_kcal).toBe(80);
    expect(result.macros.protein_g).toBe(0);
    expect(result.macros.carbs_g).toBe(21);
    expect(result.macros.fat_g).toBe(0);
  });

  it('should throw error for empty array', () => {
    expect(() => calculateTotals([])).toThrow(ValidationError);
  });

  it('should throw error for non-array input', () => {
    expect(() => calculateTotals(null as any)).toThrow(ValidationError);
  });
});

// =============================================================================
// NAMING CONVENTION TESTS
// =============================================================================

describe('formatFoodName', () => {
  it('should convert to lowercase', () => {
    expect(formatFoodName('APPLE')).toBe('apple');
    expect(formatFoodName('Chicken Breast')).toBe('chicken breast');
  });

  it('should remove brand names', () => {
    expect(formatFoodName('Coca-Cola®')).toBe('');
    expect(formatFoodName('McDonald\'s Big Mac™')).toBe('big mac');
    expect(formatFoodName('Kellogg\'s Corn Flakes')).toBe('corn flakes');
  });

  it('should remove fantasy names', () => {
    expect(formatFoodName('Grandma\'s Famous Apple Pie')).toBe('apple pie');
    expect(formatFoodName('Premium Deluxe Burger')).toBe('burger');
    expect(formatFoodName('Artisan Crafted Bread')).toBe('bread');
  });

  it('should normalize common food names', () => {
    expect(formatFoodName('Chicken Breast')).toBe('chicken breast');
    expect(formatFoodName('Sweet Potato')).toBe('sweet potato');
    expect(formatFoodName('Brown Rice')).toBe('brown rice');
  });

  it('should handle complex brand removal', () => {
    expect(formatFoodName('Mom\'s Homemade Premium Pasta')).toBe('pasta');
    expect(formatFoodName('Artisan Parmesan Cheese®')).toBe('parmesan cheese');
  });

  it('should throw error for empty string', () => {
    expect(() => formatFoodName('')).toThrow(ValidationError);
    expect(() => formatFoodName('   ')).toThrow(ValidationError);
  });

  it('should throw error for non-string input', () => {
    expect(() => formatFoodName(null as any)).toThrow(ValidationError);
    expect(() => formatFoodName(123 as any)).toThrow(ValidationError);
  });

  it('should truncate long names', () => {
    const longName = 'a'.repeat(60);
    const result = formatFoodName(longName);
    expect(result.length).toBeLessThanOrEqual(50);
  });

  it('should remove articles and prepositions', () => {
    expect(formatFoodName('A Big Apple')).toBe('big apple');
    expect(formatFoodName('The Best Pasta')).toBe('best pasta');
    expect(formatFoodName('An Orange')).toBe('orange');
  });
});

// =============================================================================
// ASSUMPTIONS AND NOTES TESTS
// =============================================================================

describe('formatAssumptions', () => {
  it('should format valid assumptions array', () => {
    const assumptions = ['Assumption 1', 'Assumption 2', '  Assumption 3  '];
    const result = formatAssumptions(assumptions);
    
    expect(result).toEqual(['Assumption 1', 'Assumption 2', 'Assumption 3']);
  });

  it('should filter out empty strings', () => {
    const assumptions = ['Valid', '', '  ', 'Also valid'];
    const result = formatAssumptions(assumptions);
    
    expect(result).toEqual(['Valid', 'Also valid']);
  });

  it('should limit to 10 assumptions', () => {
    const manyAssumptions = Array(15).fill('assumption');
    const result = formatAssumptions(manyAssumptions);
    
    expect(result).toHaveLength(10);
  });

  it('should handle non-array input', () => {
    expect(formatAssumptions(null as any)).toEqual([]);
    expect(formatAssumptions('not an array' as any)).toEqual([]);
  });

  it('should filter out non-string items', () => {
    const mixedArray = ['Valid', 123, null, 'Also valid', undefined] as any;
    const result = formatAssumptions(mixedArray);
    
    expect(result).toEqual(['Valid', 'Also valid']);
  });
});

describe('formatNotes', () => {
  it('should format valid notes string', () => {
    const notes = '  This is a note  ';
    const result = formatNotes(notes);
    
    expect(result).toBe('This is a note');
  });

  it('should truncate long notes', () => {
    const longNotes = 'a'.repeat(250);
    const result = formatNotes(longNotes);
    
    expect(result.length).toBe(200);
    expect(result.endsWith('...')).toBe(true);
  });

  it('should handle empty or invalid input', () => {
    expect(formatNotes('')).toBe('');
    expect(formatNotes(null as any)).toBe('');
    expect(formatNotes(undefined as any)).toBe('');
  });

  it('should handle exactly 200 characters', () => {
    const exactNotes = 'a'.repeat(200);
    const result = formatNotes(exactNotes);
    
    expect(result.length).toBe(200);
    expect(result.endsWith('...')).toBe(false);
  });
});

// =============================================================================
// ERROR HANDLING AND RECOVERY TESTS
// =============================================================================

describe('createFallbackResponse', () => {
  it('should create valid fallback response', () => {
    const error = new Error('Test error');
    const result = createFallbackResponse(error);
    
    expect(result.items).toHaveLength(1);
    expect(result.items[0].name).toBe('unknown food');
    expect(result.items[0].confidence).toBe(0.1);
    expect(result.total.calories_kcal).toBe(100);
    expect(result.assumptions).toContain('Analysis failed, using fallback response');
    expect(result.assumptions).toContain('Error: Test error');
  });

  it('should include raw data context when provided', () => {
    const error = new Error('Test error');
    const rawData = { analysis_notes: 'Failed analysis' };
    const result = createFallbackResponse(error, rawData);
    
    expect(result.assumptions).toContain('Error: Test error');
  });
});

describe('applyRoundingRules', () => {
  it('should apply rounding rules to response', () => {
    const response: AnalyzeResponse = {
      items: [
        {
          name: 'test food',
          portion_grams: 123, // Should round to 125
          calories_kcal: 87, // Should round to 85
          macros: { protein_g: 5.7, carbs_g: 12.3, fat_g: 2.1 }, // Should round to integers
          confidence: 0.9
        }
      ],
      total: { calories_kcal: 87, macros: { protein_g: 5.7, carbs_g: 12.3, fat_g: 2.1 } },
      assumptions: [],
      notes: ''
    };

    const result = applyRoundingRules(response);
    
    expect(result.items[0].portion_grams).toBe(125);
    expect(result.items[0].calories_kcal).toBe(85);
    expect(result.items[0].macros.protein_g).toBe(6);
    expect(result.items[0].macros.carbs_g).toBe(12);
    expect(result.items[0].macros.fat_g).toBe(2);
    expect(result.total.calories_kcal).toBe(85); // Recalculated
  });
});

describe('fixMathematicalConsistency', () => {
  it('should fix inconsistent totals', () => {
    const response: AnalyzeResponse = {
      items: [
        {
          name: 'item1',
          portion_grams: 100,
          calories_kcal: 50,
          macros: { protein_g: 5, carbs_g: 10, fat_g: 1 },
          confidence: 0.9
        },
        {
          name: 'item2',
          portion_grams: 100,
          calories_kcal: 75,
          macros: { protein_g: 3, carbs_g: 15, fat_g: 2 },
          confidence: 0.8
        }
      ],
      total: { 
        calories_kcal: 100, // Wrong! Should be 125
        macros: { protein_g: 5, carbs_g: 20, fat_g: 2 } // Wrong! Should be 8, 25, 3
      },
      assumptions: [],
      notes: ''
    };

    const result = fixMathematicalConsistency(response);
    
    expect(result.total.calories_kcal).toBe(125);
    expect(result.total.macros.protein_g).toBe(8);
    expect(result.total.macros.carbs_g).toBe(25);
    expect(result.total.macros.fat_g).toBe(3);
  });
});

// =============================================================================
// VALIDATION TESTS
// =============================================================================

describe('validateFormattedResponse', () => {
  const validResponse: AnalyzeResponse = {
    items: [
      {
        name: 'apple',
        portion_grams: 150,
        calories_kcal: 80,
        macros: { protein_g: 0, carbs_g: 21, fat_g: 0 },
        confidence: 0.95
      }
    ],
    total: {
      calories_kcal: 80,
      macros: { protein_g: 0, carbs_g: 21, fat_g: 0 }
    },
    assumptions: ['Test assumption'],
    notes: 'Test notes'
  };

  it('should validate correct response', () => {
    const result = validateFormattedResponse(validResponse);
    
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should detect mathematical inconsistency', () => {
    const inconsistentResponse = {
      ...validResponse,
      total: {
        calories_kcal: 100, // Wrong! Should be 80
        macros: { protein_g: 0, carbs_g: 21, fat_g: 0 }
      }
    };

    const result = validateFormattedResponse(inconsistentResponse);
    
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Mathematical inconsistency: individual values do not sum to totals');
  });

  it('should detect rounding rule violations', () => {
    const badRoundingResponse = {
      ...validResponse,
      items: [
        {
          ...validResponse.items[0],
          portion_grams: 123, // Not divisible by 5
          calories_kcal: 87 // Not divisible by 5
        }
      ],
      total: {
        calories_kcal: 87,
        macros: { protein_g: 0, carbs_g: 21, fat_g: 0 }
      }
    };

    const result = validateFormattedResponse(badRoundingResponse);
    
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('portion not rounded to 5g'))).toBe(true);
    expect(result.errors.some(e => e.includes('calories not rounded to 5kcal'))).toBe(true);
  });

  it('should detect naming convention violations', () => {
    const badNamingResponse = {
      ...validResponse,
      items: [
        {
          ...validResponse.items[0],
          name: 'APPLE' // Should be lowercase
        }
      ]
    };

    const result = validateFormattedResponse(badNamingResponse);
    
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('name does not follow naming conventions'))).toBe(true);
  });
});

// =============================================================================
// EDGE CASES AND ERROR SCENARIOS
// =============================================================================

describe('Edge Cases', () => {
  it('should handle very small portions', () => {
    const smallPortionItem = {
      ...mockRawAnalysis.identified_items[0],
      estimated_grams: 2 // Should round to 5 (minimum)
    };

    const result = formatSingleFoodItem(smallPortionItem);
    expect(result.portion_grams).toBe(5);
  });

  it('should handle very large portions', () => {
    const largePortionItem = {
      ...mockRawAnalysis.identified_items[0],
      estimated_grams: 1000
    };

    const result = formatSingleFoodItem(largePortionItem);
    expect(result.portion_grams).toBe(1000);
  });

  it('should handle zero confidence', () => {
    const zeroConfidenceItem = {
      ...mockRawAnalysis.identified_items[0],
      confidence: 0
    };

    const result = formatSingleFoodItem(zeroConfidenceItem);
    expect(result.confidence).toBe(0);
  });

  it('should handle maximum confidence', () => {
    const maxConfidenceItem = {
      ...mockRawAnalysis.identified_items[0],
      confidence: 1
    };

    const result = formatSingleFoodItem(maxConfidenceItem);
    expect(result.confidence).toBe(1);
  });

  it('should handle very high calorie foods', () => {
    const highCalorieItem = {
      ...mockRawAnalysis.identified_items[0],
      calories_per_100g: 900,
      estimated_grams: 100
    };

    const result = formatSingleFoodItem(highCalorieItem);
    expect(result.calories_kcal).toBe(900);
  });
});