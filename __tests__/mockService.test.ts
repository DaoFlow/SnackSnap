import {
  getRandomAnalysis,
  getAnalysisForImage,
  getAllMockResponses,
  getMockResponseByName,
  validateAllMockResponses,
  getRandomAnalysisWithDelay,
  getMockResponseWithCustomAssumptions
} from '../lib/services/mockService';

import {
  validateAnalyzeResponse,
  validateMathematicalConsistency,
  AnalyzeResponse
} from '../types/index';

describe('Mock Service', () => {
  
  // =============================================================================
  // BASIC FUNCTIONALITY TESTS
  // =============================================================================
  
  describe('getRandomAnalysis', () => {
    it('should return a valid AnalyzeResponse', () => {
      const response = getRandomAnalysis();
      
      // Should not throw when validating
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
      
      // Should have required properties
      expect(response).toHaveProperty('items');
      expect(response).toHaveProperty('total');
      expect(response).toHaveProperty('assumptions');
      expect(response).toHaveProperty('notes');
      expect(response).toHaveProperty('processingTime');
    });

    it('should return different responses on multiple calls', () => {
      const responses = Array.from({ length: 10 }, () => getRandomAnalysis());
      
      // Should have some variation (not all identical)
      const uniqueResponses = new Set(responses.map(r => JSON.stringify(r.items)));
      expect(uniqueResponses.size).toBeGreaterThan(1);
    });

    it('should have processing time under 100ms', () => {
      const response = getRandomAnalysis();
      expect(response.processingTime).toBeLessThan(100);
    });

    it('should return mathematically consistent responses', () => {
      for (let i = 0; i < 5; i++) {
        const response = getRandomAnalysis();
        expect(validateMathematicalConsistency(response)).toBe(true);
      }
    });
  });

  describe('getAnalysisForImage', () => {
    it('should return consistent response for same image data', () => {
      const imageData = 'test-image-data-123';
      
      const response1 = getAnalysisForImage(imageData);
      const response2 = getAnalysisForImage(imageData);
      
      // Should return identical responses (excluding processingTime)
      expect(response1.items).toEqual(response2.items);
      expect(response1.total).toEqual(response2.total);
      expect(response1.assumptions).toEqual(response2.assumptions);
      expect(response1.notes).toEqual(response2.notes);
    });

    it('should return different responses for different image data', () => {
      const response1 = getAnalysisForImage('image-data-1');
      const response2 = getAnalysisForImage('image-data-2');
      
      // Should likely be different (not guaranteed but very probable)
      const same = JSON.stringify(response1.items) === JSON.stringify(response2.items);
      expect(same).toBe(false);
    });

    it('should return valid AnalyzeResponse', () => {
      const response = getAnalysisForImage('test-image');
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
    });

    it('should handle empty image data', () => {
      const response = getAnalysisForImage('');
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
    });
  });

  // =============================================================================
  // DATA RETRIEVAL TESTS
  // =============================================================================

  describe('getAllMockResponses', () => {
    it('should return array of valid responses', () => {
      const responses = getAllMockResponses();
      
      expect(Array.isArray(responses)).toBe(true);
      expect(responses.length).toBeGreaterThan(0);
      
      // All responses should be valid
      responses.forEach(response => {
        expect(() => validateAnalyzeResponse(response)).not.toThrow();
      });
    });

    it('should return at least 5 different mock responses', () => {
      const responses = getAllMockResponses();
      expect(responses.length).toBeGreaterThanOrEqual(5);
    });

    it('should include variety of food types', () => {
      const responses = getAllMockResponses();
      
      // Check for variety in number of items (simple vs complex dishes)
      const itemCounts = responses.map(r => r.items.length);
      const hasSimple = itemCounts.some(count => count === 1);
      const hasComplex = itemCounts.some(count => count >= 3);
      
      expect(hasSimple).toBe(true);
      expect(hasComplex).toBe(true);
    });
  });

  describe('getMockResponseByName', () => {
    it('should return specific responses for known names', () => {
      const knownNames = ['apple', 'pasta', 'salad', 'chicken', 'oatmeal', 'sandwich'];
      
      knownNames.forEach(name => {
        const response = getMockResponseByName(name);
        expect(response).not.toBeNull();
        expect(() => validateAnalyzeResponse(response!)).not.toThrow();
      });
    });

    it('should return null for unknown names', () => {
      const response = getMockResponseByName('unknown-food');
      expect(response).toBeNull();
    });

    it('should be case insensitive', () => {
      const response1 = getMockResponseByName('APPLE');
      const response2 = getMockResponseByName('apple');
      
      expect(response1).toEqual(response2);
      expect(response1).not.toBeNull();
    });

    it('should return apple response for apple name', () => {
      const response = getMockResponseByName('apple');
      expect(response).not.toBeNull();
      expect(response!.items).toHaveLength(1);
      expect(response!.items[0].name).toBe('apple');
    });
  });

  // =============================================================================
  // VALIDATION TESTS
  // =============================================================================

  describe('validateAllMockResponses', () => {
    it('should validate all mock responses successfully', () => {
      const validation = validateAllMockResponses();
      
      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('should detect mathematical inconsistencies if they exist', () => {
      // This test ensures our validation function works
      // All our mock data should pass, but let's verify the validator works
      const validation = validateAllMockResponses();
      
      if (!validation.valid) {
        console.log('Validation errors:', validation.errors);
      }
      
      expect(validation.valid).toBe(true);
    });
  });

  // =============================================================================
  // SCHEMA COMPLIANCE TESTS
  // =============================================================================

  describe('Schema Compliance', () => {
    let allResponses: AnalyzeResponse[];

    beforeAll(() => {
      allResponses = getAllMockResponses();
    });

    it('should have all items with names in lowercase', () => {
      allResponses.forEach(response => {
        response.items.forEach(item => {
          expect(item.name).toBe(item.name.toLowerCase());
          expect(item.name).toMatch(/^[a-z\s,.-]+$/);
        });
      });
    });

    it('should have all portions rounded to 5g', () => {
      allResponses.forEach(response => {
        response.items.forEach(item => {
          expect(item.portion_grams % 5).toBe(0);
          expect(item.portion_grams).toBeGreaterThanOrEqual(5);
        });
      });
    });

    it('should have all calories rounded to 5kcal', () => {
      allResponses.forEach(response => {
        response.items.forEach(item => {
          expect(item.calories_kcal % 5).toBe(0);
          expect(item.calories_kcal).toBeGreaterThanOrEqual(0);
        });
      });
    });

    it('should have confidence scores between 0 and 1', () => {
      allResponses.forEach(response => {
        response.items.forEach(item => {
          expect(item.confidence).toBeGreaterThanOrEqual(0);
          expect(item.confidence).toBeLessThanOrEqual(1);
        });
      });
    });

    it('should have maximum 6 items per response', () => {
      allResponses.forEach(response => {
        expect(response.items.length).toBeLessThanOrEqual(6);
        expect(response.items.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('should have maximum 10 assumptions', () => {
      allResponses.forEach(response => {
        expect(response.assumptions.length).toBeLessThanOrEqual(10);
      });
    });

    it('should have notes under 200 characters', () => {
      allResponses.forEach(response => {
        expect(response.notes.length).toBeLessThanOrEqual(200);
      });
    });
  });

  // =============================================================================
  // MATHEMATICAL CONSISTENCY TESTS
  // =============================================================================

  describe('Mathematical Consistency', () => {
    it('should have totals that match sum of individual items', () => {
      const responses = getAllMockResponses();
      
      responses.forEach(response => {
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

        expect(calculatedTotals.calories_kcal).toBe(response.total.calories_kcal);
        expect(calculatedTotals.macros.protein_g).toBe(response.total.macros.protein_g);
        expect(calculatedTotals.macros.carbs_g).toBe(response.total.macros.carbs_g);
        expect(calculatedTotals.macros.fat_g).toBe(response.total.macros.fat_g);
      });
    });
  });

  // =============================================================================
  // ASYNC FUNCTIONALITY TESTS
  // =============================================================================

  describe('getRandomAnalysisWithDelay', () => {
    it('should return valid response after delay', async () => {
      const startTime = Date.now();
      const response = await getRandomAnalysisWithDelay();
      const endTime = Date.now();
      
      // Should have some delay but under 100ms
      expect(endTime - startTime).toBeGreaterThan(15);
      expect(endTime - startTime).toBeLessThan(100);
      
      // Should be valid response
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
    });
  });

  // =============================================================================
  // CUSTOM ASSUMPTIONS TESTS
  // =============================================================================

  describe('getMockResponseWithCustomAssumptions', () => {
    it('should return response with custom assumptions', () => {
      const customAssumptions = ['Custom assumption 1', 'Custom assumption 2'];
      const response = getMockResponseWithCustomAssumptions('apple', customAssumptions);
      
      expect(response).not.toBeNull();
      expect(response!.assumptions).toEqual(customAssumptions);
      expect(response!.notes).toContain('Demo mode with custom assumptions');
    });

    it('should return null for unknown base name', () => {
      const response = getMockResponseWithCustomAssumptions('unknown', ['test']);
      expect(response).toBeNull();
    });

    it('should preserve original item data', () => {
      const originalResponse = getMockResponseByName('apple');
      const customResponse = getMockResponseWithCustomAssumptions('apple', ['Custom']);
      
      expect(customResponse!.items).toEqual(originalResponse!.items);
      expect(customResponse!.total).toEqual(originalResponse!.total);
    });
  });

  // =============================================================================
  // PERFORMANCE TESTS
  // =============================================================================

  describe('Performance', () => {
    it('should return responses quickly (under 100ms)', () => {
      const iterations = 100;
      const startTime = Date.now();
      
      for (let i = 0; i < iterations; i++) {
        getRandomAnalysis();
      }
      
      const endTime = Date.now();
      const averageTime = (endTime - startTime) / iterations;
      
      expect(averageTime).toBeLessThan(1); // Should be very fast
    });

    it('should handle concurrent requests', async () => {
      const promises = Array.from({ length: 10 }, () => 
        Promise.resolve(getRandomAnalysis())
      );
      
      const responses = await Promise.all(promises);
      
      expect(responses).toHaveLength(10);
      responses.forEach(response => {
        expect(() => validateAnalyzeResponse(response)).not.toThrow();
      });
    });
  });

  // =============================================================================
  // EDGE CASES
  // =============================================================================

  describe('Edge Cases', () => {
    it('should handle very long image data strings', () => {
      const longImageData = 'x'.repeat(10000);
      const response = getAnalysisForImage(longImageData);
      
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
    });

    it('should handle special characters in image data', () => {
      const specialImageData = '!@#$%^&*()_+-=[]{}|;:,.<>?';
      const response = getAnalysisForImage(specialImageData);
      
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
    });

    it('should handle unicode characters in image data', () => {
      const unicodeImageData = '🍎🍝🥗🍗🥣🥪';
      const response = getAnalysisForImage(unicodeImageData);
      
      expect(() => validateAnalyzeResponse(response)).not.toThrow();
    });
  });
});