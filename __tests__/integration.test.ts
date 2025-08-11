import { createMocks } from 'node-mocks-http';
import handler from '../pages/api/analyze';
import { AnalyzeRequest, AnalyzeResponse, ApiError, validateAnalyzeResponse } from '../types/index';

// Helper function to create mocks with unique IP
let testCounter = 0;
const createMocksWithUniqueIP = (options: any = {}) => {
  testCounter++;
  const uniqueIP = `192.168.${Math.floor(testCounter / 255)}.${testCounter % 255}`;
  
  return createMocks({
    ...options,
    headers: {
      'x-forwarded-for': uniqueIP,
      ...options.headers
    }
  });
};

// Mock the OpenAI service to avoid real API calls during testing
jest.mock('../lib/services/openaiService', () => ({
  getOpenAIService: jest.fn(),
  isOpenAIConfigured: jest.fn(() => false), // Default to demo mode for tests
  OpenAIServiceError: class extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'OpenAIServiceError';
    }
  }
}));

// Mock the auth utility to control authentication behavior
jest.mock('../lib/utils/auth', () => ({
  validateBasicAuth: jest.fn(() => ({ authenticated: true })),
  isDemoAuthRequired: jest.fn(() => false),
  createAuthChallenge: jest.fn(() => 'Basic realm="Demo Access"')
}));

describe('API Integration Tests', () => {
  
  // =============================================================================
  // SETUP AND TEARDOWN
  // =============================================================================
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset environment variables
    process.env.NODE_ENV = 'test';
    delete process.env.OPENAI_API_KEY;
    delete process.env.DEMO_AUTH_REQUIRED; // Disable auth by default
    
    // Reset auth mocks to default behavior
    const authMock = require('../lib/utils/auth');
    authMock.isDemoAuthRequired.mockReturnValue(false);
    authMock.validateBasicAuth.mockReturnValue({ authenticated: true });
  });

  // =============================================================================
  // COMPLETE API WORKFLOW TESTS
  // =============================================================================

  describe('Complete API Workflow', () => {
    
    it('should handle complete demo mode workflow successfully', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: validRequest,
      });

      await handler(req, res);

      if (res._getStatusCode() !== 200) {
        console.log('Error response:', res._getData());
      }
      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      
      // Validate response structure
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      
      // Check required fields
      expect(responseData.items).toBeDefined();
      expect(responseData.total).toBeDefined();
      expect(responseData.assumptions).toBeDefined();
      expect(responseData.notes).toBeDefined();
      expect(responseData.processingTime).toBeDefined();
      
      // Check demo mode indicators
      expect(responseData.assumptions.some(a => a.includes('Demo mode'))).toBe(true);
      
      // Check processing time is reasonable for demo mode
      expect(responseData.processingTime).toBeLessThan(100);
    });

    it('should handle URL image input in demo mode', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'https://example.com/food-image.jpg',
        imageType: 'url',
        demoMode: true,
        hints: 'fresh apple'
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      expect(responseData.assumptions.some(a => a.includes('Demo mode'))).toBe(true);
    });

    it('should fallback to demo mode when OpenAI is not configured', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: false // Request production mode
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      
      // Should indicate fallback to demo mode
      expect(responseData.assumptions.some(a => 
        a.includes('OpenAI API key not configured') || 
        a.includes('demo response')
      )).toBe(true);
    });

    it('should include processing time in response', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
      });

      const startTime = Date.now();
      await handler(req, res);
      const endTime = Date.now();

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      expect(responseData.processingTime).toBeDefined();
      expect(responseData.processingTime).toBeGreaterThanOrEqual(0);
      expect(responseData.processingTime).toBeLessThan(endTime - startTime + 10); // Allow small margin
    });
  });

  // =============================================================================
  // ERROR HANDLING WORKFLOW TESTS
  // =============================================================================

  describe('Error Handling Workflow', () => {
    
    it('should handle invalid HTTP method', async () => {
      const { req, res } = createMocksWithUniqueIP({
        method: 'GET',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Method not allowed');
      expect(errorData.statusCode).toBe(405);
    });

    it('should handle missing request body', async () => {
      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: null,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Invalid request data');
      expect(errorData.statusCode).toBe(400);
    });

    it('should handle invalid request data', async () => {
      const invalidRequest = {
        image: '', // Empty image
        imageType: 'invalid' // Invalid type
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: invalidRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Invalid request data');
      expect(errorData.statusCode).toBe(400);
    });

    it('should handle invalid image URL', async () => {
      const invalidRequest: AnalyzeRequest = {
        image: 'not-a-valid-url',
        imageType: 'url',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: invalidRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Invalid image format');
      expect(errorData.statusCode).toBe(400);
    });

    it('should handle invalid base64 data', async () => {
      const invalidRequest: AnalyzeRequest = {
        image: 'invalid-base64-data!@#$',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: invalidRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Invalid image format');
      expect(errorData.statusCode).toBe(400);
    });

    it('should handle CORS preflight requests', async () => {
      const { req, res } = createMocksWithUniqueIP({
        method: 'OPTIONS',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getData()).toBe('');
    });
  });

  // =============================================================================
  // RATE LIMITING WORKFLOW TESTS
  // =============================================================================

  describe('Rate Limiting Workflow', () => {
    
    it('should allow requests within rate limit', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      // Make 5 requests (should all succeed)
      for (let i = 0; i < 5; i++) {
        const { req, res } = createMocksWithUniqueIP({
          method: 'POST',
          body: validRequest,
          headers: {
            'x-forwarded-for': '192.168.1.100' // Consistent IP
          }
        });

        await handler(req, res);
        expect(res._getStatusCode()).toBe(200);
      }
    });

    it('should enforce rate limit after exceeding threshold', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const testIP = '192.168.1.101';

      // Make 10 requests (at the limit)
      for (let i = 0; i < 10; i++) {
        const { req, res } = createMocksWithUniqueIP({
          method: 'POST',
          body: validRequest,
          headers: {
            'x-forwarded-for': testIP
          }
        });

        await handler(req, res);
        expect(res._getStatusCode()).toBe(200);
      }

      // 11th request should be rate limited
      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
        headers: {
          'x-forwarded-for': testIP
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(429);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Rate limit exceeded');
      expect(errorData.statusCode).toBe(429);
      expect(res.getHeader('Retry-After')).toBeDefined();
    });

    it('should handle different IPs independently', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      // Make 10 requests from first IP
      for (let i = 0; i < 10; i++) {
        const { req, res } = createMocksWithUniqueIP({
          method: 'POST',
          body: validRequest,
          headers: { 'x-forwarded-for': '192.168.1.102' }
        });
        await handler(req, res);
        expect(res._getStatusCode()).toBe(200);
      }

      // Request from different IP should still work
      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
        headers: { 'x-forwarded-for': '192.168.1.103' }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(200);
    });
  });

  // =============================================================================
  // AUTHENTICATION WORKFLOW TESTS
  // =============================================================================

  describe('Authentication Workflow', () => {
    
    beforeEach(() => {
      // Mock auth functions for these tests
      const authMock = require('../lib/utils/auth');
      authMock.isDemoAuthRequired.mockReturnValue(true);
      authMock.validateBasicAuth.mockReturnValue({ authenticated: true });
    });

    it('should allow authenticated demo access', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
        headers: {
          'authorization': 'Basic dGVzdDp0ZXN0' // test:test in base64
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(200);
    });

    it('should reject unauthenticated demo access when required', async () => {
      const authMock = require('../lib/utils/auth');
      authMock.validateBasicAuth.mockReturnValue({ 
        authenticated: false, 
        error: 'Invalid credentials' 
      });

      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(401);
      expect(res.getHeader('WWW-Authenticate')).toBeDefined();
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Authentication required');
      expect(errorData.statusCode).toBe(401);
    });
  });

  // =============================================================================
  // REQUEST SIZE LIMITS WORKFLOW TESTS
  // =============================================================================

  describe('Request Size Limits Workflow', () => {
    
    it('should handle normal sized requests', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,' + 'a'.repeat(1000), // 1KB image
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
        headers: {
          'content-length': '1500' // Reasonable size
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(200);
    });

    it('should reject oversized requests', async () => {
      const oversizedRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: oversizedRequest,
        headers: {
          'content-length': '11000000' // 11MB (over 10MB limit)
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(413);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Request too large');
      expect(errorData.statusCode).toBe(413);
    });
  });

  // =============================================================================
  // ACCEPTANCE TEST CASES (Requirements 6.1-6.5)
  // =============================================================================

  describe('Acceptance Test Cases', () => {
    
    /**
     * Requirement 6.1: Simple Dish Test
     * WHEN testing simple dishes THEN the system SHALL correctly identify and analyze basic food items
     */
    it('should correctly analyze simple dish (single food item)', async () => {
      const simpleRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: simpleRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      
      // Validate response structure
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      
      // Should identify at least one item
      expect(responseData.items.length).toBeGreaterThanOrEqual(1);
      
      // For simple dishes, confidence should be reasonably high
      const avgConfidence = responseData.items.reduce((sum, item) => sum + item.confidence, 0) / responseData.items.length;
      expect(avgConfidence).toBeGreaterThan(0.7);
      
      // Check rounding rules
      responseData.items.forEach(item => {
        expect(item.portion_grams % 5).toBe(0);
        expect(item.calories_kcal % 5).toBe(0);
      });
      
      // Check mathematical consistency
      const calculatedCalories = responseData.items.reduce((sum, item) => sum + item.calories_kcal, 0);
      expect(calculatedCalories).toBe(responseData.total.calories_kcal);
      
      // Should have assumptions documented
      expect(responseData.assumptions.length).toBeGreaterThan(0);
      
      // Processing time should be reasonable
      expect(responseData.processingTime).toBeLessThan(5000); // 5 seconds max
    });

    /**
     * Requirement 6.2: Complex Dish Test  
     * WHEN testing complex dishes THEN the system SHALL break down multiple components accurately
     */
    it('should correctly analyze complex dish (multiple components)', async () => {
      const complexRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true,
        hints: 'pasta with sauce and cheese'
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: complexRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      
      // Validate response structure
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      
      // Complex dishes should have multiple components (2-6 items)
      expect(responseData.items.length).toBeGreaterThanOrEqual(2);
      expect(responseData.items.length).toBeLessThanOrEqual(6);
      
      // Check that all items have valid names (lowercase, no brands)
      responseData.items.forEach(item => {
        expect(item.name).toBe(item.name.toLowerCase());
        expect(item.name).toMatch(/^[a-z\s,.-]+$/);
        expect(item.name.length).toBeGreaterThan(0);
      });
      
      // Mathematical consistency check - totals must equal sum of parts
      const calculatedTotals = responseData.items.reduce(
        (totals, item) => ({
          calories_kcal: totals.calories_kcal + item.calories_kcal,
          protein_g: totals.protein_g + item.macros.protein_g,
          carbs_g: totals.carbs_g + item.macros.carbs_g,
          fat_g: totals.fat_g + item.macros.fat_g
        }),
        { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
      );
      
      expect(calculatedTotals.calories_kcal).toBe(responseData.total.calories_kcal);
      expect(calculatedTotals.protein_g).toBe(responseData.total.macros.protein_g);
      expect(calculatedTotals.carbs_g).toBe(responseData.total.macros.carbs_g);
      expect(calculatedTotals.fat_g).toBe(responseData.total.macros.fat_g);
      
      // Should have detailed assumptions for complex analysis
      expect(responseData.assumptions.length).toBeGreaterThan(1);
      
      // Should have descriptive notes
      expect(responseData.notes.length).toBeGreaterThan(0);
      expect(responseData.notes.length).toBeLessThanOrEqual(200);
    });

    /**
     * Requirement 6.3: Edge Case Test
     * WHEN testing edge cases THEN the system SHALL handle unusual or ambiguous food images appropriately
     */
    it('should handle edge cases and ambiguous images appropriately', async () => {
      const edgeCaseRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: edgeCaseRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      
      // Should still return valid response structure
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      
      // Should have at least one item (fallback behavior)
      expect(responseData.items.length).toBeGreaterThanOrEqual(1);
      
      // For ambiguous cases, confidence might be lower
      const hasLowConfidence = responseData.items.some(item => item.confidence < 0.8);
      // This is acceptable for edge cases - system should indicate uncertainty
      
      // Should have assumptions explaining the uncertainty
      expect(responseData.assumptions.length).toBeGreaterThan(0);
      
      // Assumptions should indicate uncertainty or estimation
      const hasUncertaintyIndicators = responseData.assumptions.some(assumption =>
        assumption.toLowerCase().includes('estimated') ||
        assumption.toLowerCase().includes('assumed') ||
        assumption.toLowerCase().includes('uncertain') ||
        assumption.toLowerCase().includes('unclear')
      );
      expect(hasUncertaintyIndicators).toBe(true);
      
      // Should still follow all formatting rules
      responseData.items.forEach(item => {
        expect(item.portion_grams % 5).toBe(0);
        expect(item.calories_kcal % 5).toBe(0);
        expect(item.confidence).toBeGreaterThanOrEqual(0);
        expect(item.confidence).toBeLessThanOrEqual(1);
      });
    });

    /**
     * Requirement 6.4: Text Hints Test
     * WHEN testing with text hints THEN the system SHALL incorporate user-provided context into the analysis
     */
    it('should incorporate text hints into analysis', async () => {
      const hintsRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true,
        hints: 'half portion, no dressing, organic ingredients'
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: hintsRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      
      // Validate response structure
      expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      
      // Hints should be acknowledged in assumptions or notes
      const hintsAcknowledged = 
        responseData.assumptions.some(assumption => 
          assumption.toLowerCase().includes('half') ||
          assumption.toLowerCase().includes('portion') ||
          assumption.toLowerCase().includes('no dressing') ||
          assumption.toLowerCase().includes('user')
        ) ||
        responseData.notes.toLowerCase().includes('hint') ||
        responseData.notes.toLowerCase().includes('user');
      
      expect(hintsAcknowledged).toBe(true);
      
      // Should still return valid nutritional data
      expect(responseData.items.length).toBeGreaterThanOrEqual(1);
      
      // Portion sizes might be adjusted based on "half portion" hint
      // (In demo mode, this is simulated behavior)
      responseData.items.forEach(item => {
        expect(item.portion_grams).toBeGreaterThan(0);
        expect(item.calories_kcal).toBeGreaterThanOrEqual(0);
      });
      
      // Mathematical consistency should still hold
      const calculatedCalories = responseData.items.reduce((sum, item) => sum + item.calories_kcal, 0);
      expect(calculatedCalories).toBe(responseData.total.calories_kcal);
    });

    /**
     * Requirement 6.5: Error Condition Test
     * WHEN testing error conditions THEN the system SHALL return appropriate error responses
     */
    it('should return appropriate error responses for various error conditions', async () => {
      // Test 1: Invalid image format
      const invalidImageRequest = {
        image: 'not-valid-image-data',
        imageType: 'base64',
        demoMode: true
      };

      const { req: req1, res: res1 } = createMocksWithUniqueIP({
        method: 'POST',
        body: invalidImageRequest,
      });

      await handler(req1, res1);
      expect(res1._getStatusCode()).toBe(400);
      
      const error1 = JSON.parse(res1._getData()) as ApiError;
      expect(error1.error).toBe('Invalid image format');
      expect(error1.statusCode).toBe(400);
      expect(error1.message).toBeDefined();

      // Test 2: Missing required fields
      const incompleteRequest = {
        imageType: 'base64'
        // Missing image field
      };

      const { req: req2, res: res2 } = createMocksWithUniqueIP({
        method: 'POST',
        body: incompleteRequest,
      });

      await handler(req2, res2);
      expect(res2._getStatusCode()).toBe(400);
      
      const error2 = JSON.parse(res2._getData()) as ApiError;
      expect(error2.error).toBe('Invalid request data');
      expect(error2.statusCode).toBe(400);

      // Test 3: Invalid HTTP method
      const { req: req3, res: res3 } = createMocksWithUniqueIP({
        method: 'DELETE', // Invalid method
      });

      await handler(req3, res3);
      expect(res3._getStatusCode()).toBe(405);
      
      const error3 = JSON.parse(res3._getData()) as ApiError;
      expect(error3.error).toBe('Method not allowed');
      expect(error3.statusCode).toBe(405);

      // Test 4: Invalid URL format
      const invalidUrlRequest: AnalyzeRequest = {
        image: 'ftp://invalid-protocol.com/image.jpg',
        imageType: 'url',
        demoMode: true
      };

      const { req: req4, res: res4 } = createMocksWithUniqueIP({
        method: 'POST',
        body: invalidUrlRequest,
      });

      await handler(req4, res4);
      expect(res4._getStatusCode()).toBe(400);
      
      const error4 = JSON.parse(res4._getData()) as ApiError;
      expect(error4.error).toBe('Invalid image format');
      expect(error4.statusCode).toBe(400);

      // All error responses should have consistent structure
      [error1, error2, error3, error4].forEach(error => {
        expect(error).toHaveProperty('error');
        expect(error).toHaveProperty('message');
        expect(error).toHaveProperty('statusCode');
        expect(typeof error.error).toBe('string');
        expect(typeof error.message).toBe('string');
        expect(typeof error.statusCode).toBe('number');
      });
    });
  });

  // =============================================================================
  // PERFORMANCE AND RELIABILITY TESTS
  // =============================================================================

  describe('Performance and Reliability', () => {
    
    it('should handle concurrent requests without issues', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      // Create 5 concurrent requests
      const requests = Array.from({ length: 5 }, (_, i) => {
        const { req, res } = createMocksWithUniqueIP({
          method: 'POST',
          body: validRequest,
          headers: {
            'x-forwarded-for': `192.168.1.${200 + i}` // Different IPs to avoid rate limiting
          }
        });
        return { req, res };
      });

      // Execute all requests concurrently
      const promises = requests.map(({ req, res }) => handler(req, res));
      await Promise.all(promises);

      // All requests should succeed
      requests.forEach(({ res }) => {
        expect(res._getStatusCode()).toBe(200);
        const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
        expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
      });
    });

    it('should maintain response time requirements', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
      });

      const startTime = Date.now();
      await handler(req, res);
      const endTime = Date.now();

      expect(res._getStatusCode()).toBe(200);
      
      const responseTime = endTime - startTime;
      
      // Demo mode should be under 100ms
      expect(responseTime).toBeLessThan(100);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      expect(responseData.processingTime).toBeLessThan(100);
    });

    it('should handle malformed JSON gracefully', async () => {
      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: 'invalid json {',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Invalid request data');
      expect(errorData.statusCode).toBe(400);
    });

    it('should handle empty request body', async () => {
      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: {},
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      
      const errorData = JSON.parse(res._getData()) as ApiError;
      expect(errorData.error).toBe('Invalid request data');
      expect(errorData.statusCode).toBe(400);
    });
  });

  // =============================================================================
  // SCHEMA VALIDATION INTEGRATION TESTS
  // =============================================================================

  describe('Schema Validation Integration', () => {
    
    it('should validate all demo responses against schema', async () => {
      // Test multiple demo requests to ensure all mock responses are valid
      const testRequests = [
        '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=', 
        '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k='
      ];

      for (const imageData of testRequests) {
        const validRequest: AnalyzeRequest = {
          image: `data:image/jpeg;base64,${imageData}`,
          imageType: 'base64',
          demoMode: true
        };

        const { req, res } = createMocksWithUniqueIP({
          method: 'POST',
          body: validRequest,
        });

        await handler(req, res);

        expect(res._getStatusCode()).toBe(200);
        
        const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
        
        // Should pass schema validation
        expect(() => validateAnalyzeResponse(responseData)).not.toThrow();
        
        // Should pass mathematical consistency check
        const calculatedCalories = responseData.items.reduce((sum, item) => sum + item.calories_kcal, 0);
        expect(calculatedCalories).toBe(responseData.total.calories_kcal);
      }
    });

    it('should enforce all schema constraints', async () => {
      const validRequest: AnalyzeRequest = {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
        imageType: 'base64',
        demoMode: true
      };

      const { req, res } = createMocksWithUniqueIP({
        method: 'POST',
        body: validRequest,
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      
      const responseData = JSON.parse(res._getData()) as AnalyzeResponse;
      
      // Check all schema constraints
      expect(responseData.items.length).toBeLessThanOrEqual(6); // Max 6 items
      expect(responseData.items.length).toBeGreaterThanOrEqual(1); // Min 1 item
      expect(responseData.assumptions.length).toBeLessThanOrEqual(10); // Max 10 assumptions
      expect(responseData.notes.length).toBeLessThanOrEqual(200); // Max 200 char notes
      
      responseData.items.forEach(item => {
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.name.length).toBeLessThanOrEqual(50);
        expect(item.name).toMatch(/^[a-z\s,.-]+$/); // Lowercase, no brands
        expect(item.portion_grams % 5).toBe(0); // 5g rounding
        expect(item.calories_kcal % 5).toBe(0); // 5kcal rounding
        expect(item.confidence).toBeGreaterThanOrEqual(0);
        expect(item.confidence).toBeLessThanOrEqual(1);
      });
    });
  });
});