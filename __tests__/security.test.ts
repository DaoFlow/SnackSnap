/**
 * Security-focused tests for the Food Analysis API
 * 
 * Tests rate limiting, authentication, input validation, and CORS functionality.
 * Ensures the API properly handles malicious requests and security edge cases.
 */

import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import handler from '../pages/api/analyze';
import { validateBasicAuth, isDemoAuthRequired, createAuthChallenge } from '../lib/utils/auth';

// Mock the services to avoid external dependencies
jest.mock('../lib/services/openaiService', () => ({
  getOpenAIService: jest.fn(),
  isOpenAIConfigured: jest.fn(() => false),
  OpenAIServiceError: class extends Error {}
}));

jest.mock('../lib/services/mockService', () => ({
  getRandomAnalysis: jest.fn(() => ({
    items: [{
      name: 'test food',
      portion_grams: 100,
      calories_kcal: 200,
      macros: { protein_g: 10, carbs_g: 20, fat_g: 5 },
      confidence: 0.9
    }],
    total: {
      calories_kcal: 200,
      macros: { protein_g: 10, carbs_g: 20, fat_g: 5 }
    },
    assumptions: ['Test assumption'],
    notes: 'Test analysis'
  })),
  getAnalysisForImage: jest.fn(() => ({
    items: [{
      name: 'test food',
      portion_grams: 100,
      calories_kcal: 200,
      macros: { protein_g: 10, carbs_g: 20, fat_g: 5 },
      confidence: 0.9
    }],
    total: {
      calories_kcal: 200,
      macros: { protein_g: 10, carbs_g: 20, fat_g: 5 }
    },
    assumptions: ['Test assumption'],
    notes: 'Test analysis'
  }))
}));

describe('Security Tests', () => {
  
  describe('Rate Limiting', () => {
    beforeEach(() => {
      // Clear rate limit map between tests
      jest.clearAllMocks();
    });

    it('should allow requests within rate limit', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          'x-forwarded-for': '192.168.1.100'
        },
        body: {
          image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
          imageType: 'base64',
          demoMode: true
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(200);
    });

    it('should enforce rate limit after multiple requests', async () => {
      const clientIP = '192.168.1.101';
      
      // Make 10 requests (should all succeed)
      for (let i = 0; i < 10; i++) {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: 'POST',
          headers: {
            'x-forwarded-for': clientIP
          },
          body: {
            image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
            imageType: 'base64',
            demoMode: true
          }
        });

        await handler(req, res);
        expect(res._getStatusCode()).toBe(200);
      }

      // 11th request should be rate limited
      const { req: req11, res: res11 } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          'x-forwarded-for': clientIP
        },
        body: {
          image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
          imageType: 'base64',
          demoMode: true
        }
      });

      await handler(req11, res11);
      expect(res11._getStatusCode()).toBe(429);
      expect(res11._getHeaders()['retry-after']).toBeDefined();
    });

    it('should handle different IPs independently', async () => {
      const ip1 = '192.168.1.102';
      const ip2 = '192.168.1.103';

      // Make 10 requests from IP1
      for (let i = 0; i < 10; i++) {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: 'POST',
          headers: { 'x-forwarded-for': ip1 },
          body: {
            image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
            imageType: 'base64',
            demoMode: true
          }
        });
        await handler(req, res);
      }

      // IP2 should still be able to make requests
      const { req: reqIP2, res: resIP2 } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: { 'x-forwarded-for': ip2 },
        body: {
          image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
          imageType: 'base64',
          demoMode: true
        }
      });

      await handler(reqIP2, resIP2);
      expect(resIP2._getStatusCode()).toBe(200);
    });
  });

  describe('Input Validation Security', () => {
    it('should reject requests with missing required fields', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {} // Missing required fields
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(400);
    });

    it('should reject requests with invalid image type', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          image: 'invalid_image_data',
          imageType: 'invalid_type'
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(400);
    });

    it('should reject malformed base64 data', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          image: 'not_valid_base64!@#$%',
          imageType: 'base64'
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(400);
    });

    it('should reject invalid URLs', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          image: 'not_a_valid_url',
          imageType: 'url'
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(400);
    });

    it('should reject non-HTTP/HTTPS URLs', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          image: 'ftp://example.com/image.jpg',
          imageType: 'url'
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(400);
    });

    it('should handle oversized requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          'content-length': '11000000' // 11MB (over 10MB limit)
        },
        body: {
          image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
          imageType: 'base64'
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(413);
    });
  });

  describe('HTTP Method Security', () => {
    it('should handle OPTIONS requests for CORS', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'OPTIONS'
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(200);
    });

    it('should reject GET requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET'
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(405);
    });

    it('should reject PUT requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'PUT'
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(405);
    });

    it('should reject DELETE requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'DELETE'
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe('Authentication Tests', () => {
    // Mock environment variables for auth tests
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('should validate correct basic auth credentials', () => {
      // Set environment variables before the test
      const originalUsername = process.env.DEMO_USERNAME;
      const originalPassword = process.env.DEMO_PASSWORD;
      
      process.env.DEMO_USERNAME = 'testuser';
      process.env.DEMO_PASSWORD = 'testpass';

      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        headers: {
          authorization: 'Basic ' + Buffer.from('testuser:testpass').toString('base64')
        }
      });

      const result = validateBasicAuth(req);
      expect(result.authenticated).toBe(true);
      expect(result.error).toBeUndefined();
      
      // Restore original values
      if (originalUsername !== undefined) {
        process.env.DEMO_USERNAME = originalUsername;
      } else {
        delete process.env.DEMO_USERNAME;
      }
      if (originalPassword !== undefined) {
        process.env.DEMO_PASSWORD = originalPassword;
      } else {
        delete process.env.DEMO_PASSWORD;
      }
    });

    it('should reject incorrect basic auth credentials', () => {
      const originalUsername = process.env.DEMO_USERNAME;
      const originalPassword = process.env.DEMO_PASSWORD;
      
      process.env.DEMO_USERNAME = 'testuser';
      process.env.DEMO_PASSWORD = 'testpass';

      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        headers: {
          authorization: 'Basic ' + Buffer.from('wronguser:wrongpass').toString('base64')
        }
      });

      const result = validateBasicAuth(req);
      expect(result.authenticated).toBe(false);
      expect(result.error).toBe('Invalid username or password');
      
      // Restore original values
      if (originalUsername !== undefined) {
        process.env.DEMO_USERNAME = originalUsername;
      } else {
        delete process.env.DEMO_USERNAME;
      }
      if (originalPassword !== undefined) {
        process.env.DEMO_PASSWORD = originalPassword;
      } else {
        delete process.env.DEMO_PASSWORD;
      }
    });

    it('should reject missing authorization header', () => {
      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        headers: {}
      });

      const result = validateBasicAuth(req);
      expect(result.authenticated).toBe(false);
      expect(result.error).toBe('Authorization header missing');
    });

    it('should reject invalid authorization scheme', () => {
      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        headers: {
          authorization: 'Bearer token123'
        }
      });

      const result = validateBasicAuth(req);
      expect(result.authenticated).toBe(false);
      expect(result.error).toBe('Invalid authorization scheme. Use Basic authentication');
    });

    it('should reject malformed credentials', () => {
      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        headers: {
          authorization: 'Basic invalid_base64!@#'
        }
      });

      const result = validateBasicAuth(req);
      expect(result.authenticated).toBe(false);
      // The error could be either "Failed to decode credentials" or "Invalid credentials format"
      // depending on where the parsing fails
      expect(['Failed to decode credentials', 'Invalid credentials format']).toContain(result.error);
    });

    it('should check if demo auth is required correctly', () => {
      process.env.DEMO_AUTH_REQUIRED = 'true';
      expect(isDemoAuthRequired(true)).toBe(true);
      expect(isDemoAuthRequired(false)).toBe(false);

      process.env.DEMO_AUTH_REQUIRED = 'false';
      expect(isDemoAuthRequired(true)).toBe(false);
    });

    it('should create proper WWW-Authenticate header', () => {
      const challenge = createAuthChallenge();
      expect(challenge).toBe('Basic realm="SnackSnap Demo Access", charset="UTF-8"');
    });

    it('should require authentication for demo mode when enabled', async () => {
      const originalAuthRequired = process.env.DEMO_AUTH_REQUIRED;
      const originalUsername = process.env.DEMO_USERNAME;
      const originalPassword = process.env.DEMO_PASSWORD;
      
      process.env.DEMO_AUTH_REQUIRED = 'true';
      process.env.DEMO_USERNAME = 'demo';
      process.env.DEMO_PASSWORD = 'test123';

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
          imageType: 'base64',
          demoMode: true
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(401);
      expect(res._getHeaders()['www-authenticate']).toBeDefined();
      
      // Restore original values
      if (originalAuthRequired !== undefined) {
        process.env.DEMO_AUTH_REQUIRED = originalAuthRequired;
      } else {
        delete process.env.DEMO_AUTH_REQUIRED;
      }
      if (originalUsername !== undefined) {
        process.env.DEMO_USERNAME = originalUsername;
      } else {
        delete process.env.DEMO_USERNAME;
      }
      if (originalPassword !== undefined) {
        process.env.DEMO_PASSWORD = originalPassword;
      } else {
        delete process.env.DEMO_PASSWORD;
      }
    });

    it('should allow demo mode with correct authentication', async () => {
      const originalAuthRequired = process.env.DEMO_AUTH_REQUIRED;
      const originalUsername = process.env.DEMO_USERNAME;
      const originalPassword = process.env.DEMO_PASSWORD;
      
      process.env.DEMO_AUTH_REQUIRED = 'true';
      process.env.DEMO_USERNAME = 'demo';
      process.env.DEMO_PASSWORD = 'test123';

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: 'Basic ' + Buffer.from('demo:test123').toString('base64')
        },
        body: {
          image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
          imageType: 'base64',
          demoMode: true
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(200);
      
      // Restore original values
      if (originalAuthRequired !== undefined) {
        process.env.DEMO_AUTH_REQUIRED = originalAuthRequired;
      } else {
        delete process.env.DEMO_AUTH_REQUIRED;
      }
      if (originalUsername !== undefined) {
        process.env.DEMO_USERNAME = originalUsername;
      } else {
        delete process.env.DEMO_USERNAME;
      }
      if (originalPassword !== undefined) {
        process.env.DEMO_PASSWORD = originalPassword;
      } else {
        delete process.env.DEMO_PASSWORD;
      }
    });
  });

  describe('Error Handling Security', () => {
    it('should not expose internal error details', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          image: 'data:image/jpeg;base64,invalid',
          imageType: 'base64'
        }
      });

      await handler(req, res);
      expect(res._getStatusCode()).toBe(400);
      
      const responseData = JSON.parse(res._getData());
      expect(responseData.error).toBeDefined();
      expect(responseData.message).toBeDefined();
      // Should not expose stack traces or internal paths
      expect(responseData.message).not.toContain('Error:');
      expect(responseData.message).not.toContain('/');
    });

    it('should handle malicious input gracefully', async () => {
      const maliciousInputs = [
        { image: '<script>alert("xss")</script>', imageType: 'base64' },
        { image: '../../etc/passwd', imageType: 'url' },
        { image: 'javascript:alert(1)', imageType: 'url' },
        { image: 'data:text/html,<script>alert(1)</script>', imageType: 'base64' }
      ];

      for (const maliciousInput of maliciousInputs) {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: 'POST',
          body: maliciousInput
        });

        await handler(req, res);
        expect(res._getStatusCode()).toBe(400);
      }
    });
  });
});