import { 
  OpenAIVisionService, 
  OpenAIServiceError, 
  createOpenAIService, 
  getOpenAIService,
  isOpenAIConfigured 
} from '../lib/services/openaiService';
import { RawAnalysis } from '../types';

// Mock OpenAI module
jest.mock('openai', () => {
  return {
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn()
        }
      },
      models: {
        list: jest.fn()
      }
    }))
  };
});

describe('OpenAIVisionService', () => {
  let service: OpenAIVisionService;
  let mockOpenAI: any;

  // Mock environment variables
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset environment
    process.env = {
      ...originalEnv,
      OPENAI_API_KEY: 'test-api-key',
      API_TIMEOUT_MS: '30000'
    };

    // Get the mocked OpenAI constructor
    const OpenAI = require('openai').default;
    mockOpenAI = {
      chat: {
        completions: {
          create: jest.fn()
        }
      },
      models: {
        list: jest.fn()
      }
    };
    
    OpenAI.mockImplementation(() => mockOpenAI);
    
    service = new OpenAIVisionService();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Constructor', () => {
    it('should initialize with valid API key', () => {
      expect(service).toBeInstanceOf(OpenAIVisionService);
    });

    it('should throw error when API key is missing', () => {
      delete process.env.OPENAI_API_KEY;
      
      expect(() => new OpenAIVisionService()).toThrow(
        'OPENAI_API_KEY environment variable is required'
      );
    });

    it('should use default timeout when not specified', () => {
      delete process.env.API_TIMEOUT_MS;
      expect(() => new OpenAIVisionService()).not.toThrow();
    });
  });

  describe('analyzeFood', () => {
    const mockRawAnalysis: RawAnalysis = {
      identified_items: [
        {
          name: 'grilled chicken breast',
          estimated_grams: 150,
          calories_per_100g: 165,
          protein_per_100g: 31,
          carbs_per_100g: 0,
          fat_per_100g: 3.6,
          confidence: 0.85
        }
      ],
      analysis_notes: 'Single piece of grilled chicken breast on white plate',
      assumptions_made: ['Estimated standard portion size', 'Assumed grilled preparation method']
    };

    it('should successfully analyze food image with base64 input', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(mockRawAnalysis)
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await service.analyzeFood(
        'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ...',
        'base64',
        'grilled chicken'
      );

      expect(result).toEqual(mockRawAnalysis);
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'gpt-4-vision-preview',
          messages: expect.arrayContaining([
            expect.objectContaining({
              role: 'user',
              content: expect.arrayContaining([
                expect.objectContaining({ type: 'text' }),
                expect.objectContaining({ 
                  type: 'image_url',
                  image_url: expect.objectContaining({
                    url: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ...',
                    detail: 'high'
                  })
                })
              ])
            })
          ]),
          max_tokens: 1000,
          temperature: 0.1,
          response_format: { type: 'json_object' }
        })
      );
    });

    it('should successfully analyze food image with URL input', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(mockRawAnalysis)
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const imageUrl = 'https://example.com/food-image.jpg';
      const result = await service.analyzeFood(imageUrl, 'url');

      expect(result).toEqual(mockRawAnalysis);
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: expect.arrayContaining([
                expect.objectContaining({
                  type: 'image_url',
                  image_url: expect.objectContaining({
                    url: imageUrl
                  })
                })
              ])
            })
          ])
        })
      );
    });

    it('should add data URL prefix to base64 without prefix', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(mockRawAnalysis)
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      await service.analyzeFood('/9j/4AAQSkZJRgABAQAAAQ...', 'base64');

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            expect.objectContaining({
              content: expect.arrayContaining([
                expect.objectContaining({
                  type: 'image_url',
                  image_url: expect.objectContaining({
                    url: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ...'
                  })
                })
              ])
            })
          ])
        })
      );
    });

    it('should throw error for invalid URL', async () => {
      await expect(
        service.analyzeFood('invalid-url', 'url')
      ).rejects.toThrow(OpenAIServiceError);
      
      try {
        await service.analyzeFood('invalid-url', 'url');
      } catch (error) {
        expect(error).toBeInstanceOf(OpenAIServiceError);
        expect((error as OpenAIServiceError).message).toBe('Invalid image URL format');
      }
    });

    it('should include hints in prompt when provided', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(mockRawAnalysis)
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      await service.analyzeFood(
        'data:image/jpeg;base64,test',
        'base64',
        'half portion, no sauce'
      );

      const callArgs = mockOpenAI.chat.completions.create.mock.calls[0][0];
      const textContent = callArgs.messages[0].content.find((c: any) => c.type === 'text');
      
      expect(textContent.text).toContain('USER HINTS: half portion, no sauce');
    });

    it('should retry on rate limit error', async () => {
      const rateLimitError = { status: 429, message: 'Rate limit exceeded' };
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(mockRawAnalysis)
          }
        }]
      };

      mockOpenAI.chat.completions.create
        .mockRejectedValueOnce(rateLimitError)
        .mockResolvedValue(mockResponse);

      const result = await service.analyzeFood('data:image/jpeg;base64,test', 'base64');

      expect(result).toEqual(mockRawAnalysis);
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledTimes(2);
    });

    it('should retry on server error', async () => {
      const serverError = { status: 500, message: 'Internal server error' };
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(mockRawAnalysis)
          }
        }]
      };

      mockOpenAI.chat.completions.create
        .mockRejectedValueOnce(serverError)
        .mockResolvedValue(mockResponse);

      const result = await service.analyzeFood('data:image/jpeg;base64,test', 'base64');

      expect(result).toEqual(mockRawAnalysis);
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledTimes(2);
    });

    it('should not retry on non-retryable error', async () => {
      const authError = { status: 401, message: 'Unauthorized' };

      mockOpenAI.chat.completions.create.mockRejectedValue(authError);

      await expect(
        service.analyzeFood('data:image/jpeg;base64,test', 'base64')
      ).rejects.toThrow(OpenAIServiceError);

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledTimes(1);
    });

    it('should throw OpenAIServiceError after max retries', async () => {
      const serverError = { status: 500, message: 'Internal server error' };

      mockOpenAI.chat.completions.create.mockRejectedValue(serverError);

      await expect(
        service.analyzeFood('data:image/jpeg;base64,test', 'base64')
      ).rejects.toThrow(OpenAIServiceError);

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledTimes(3); // max retries
    });

    it('should throw error for invalid JSON response', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: 'invalid json'
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      await expect(
        service.analyzeFood('data:image/jpeg;base64,test', 'base64')
      ).rejects.toThrow(OpenAIServiceError);
      
      try {
        await service.analyzeFood('data:image/jpeg;base64,test', 'base64');
      } catch (error) {
        expect(error).toBeInstanceOf(OpenAIServiceError);
        expect((error as OpenAIServiceError).message).toBe('Invalid JSON response from OpenAI');
      }
    });

    it('should throw error for empty response', async () => {
      const mockResponse = {
        choices: []
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      await expect(
        service.analyzeFood('data:image/jpeg;base64,test', 'base64')
      ).rejects.toThrow(OpenAIServiceError);
      
      try {
        await service.analyzeFood('data:image/jpeg;base64,test', 'base64');
      } catch (error) {
        expect(error).toBeInstanceOf(OpenAIServiceError);
        expect((error as OpenAIServiceError).message).toBe('No response choices received from OpenAI');
      }
    });

    it('should validate response against schema', async () => {
      const invalidResponse = {
        identified_items: [
          {
            name: 'chicken',
            // missing required fields
          }
        ],
        analysis_notes: 'test',
        assumptions_made: []
      };

      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify(invalidResponse)
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      await expect(
        service.analyzeFood('data:image/jpeg;base64,test', 'base64')
      ).rejects.toThrow();
    });
  });

  describe('isHealthy', () => {
    it('should return true when API is accessible', async () => {
      mockOpenAI.models.list.mockResolvedValue({ data: [] });

      const result = await service.isHealthy();

      expect(result).toBe(true);
      expect(mockOpenAI.models.list).toHaveBeenCalled();
    });

    it('should return false when API is not accessible', async () => {
      mockOpenAI.models.list.mockRejectedValue(new Error('API error'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });
  });

  describe('Factory functions', () => {
    it('should create service instance', () => {
      const service = createOpenAIService();
      expect(service).toBeInstanceOf(OpenAIVisionService);
    });

    it('should return singleton instance', () => {
      const service1 = getOpenAIService();
      const service2 = getOpenAIService();
      
      expect(service1).toBe(service2);
    });

    it('should check if OpenAI is configured', () => {
      expect(isOpenAIConfigured()).toBe(true);
      
      delete process.env.OPENAI_API_KEY;
      expect(isOpenAIConfigured()).toBe(false);
    });
  });

  describe('Error handling', () => {
    it('should create OpenAIServiceError with message', () => {
      const error = new OpenAIServiceError('Test error');
      
      expect(error.message).toBe('Test error');
      expect(error.name).toBe('OpenAIServiceError');
      expect(error.originalError).toBeUndefined();
      expect(error.statusCode).toBeUndefined();
    });

    it('should create OpenAIServiceError with all parameters', () => {
      const error = new OpenAIServiceError('Test error', 'Original error', 500);
      
      expect(error.message).toBe('Test error');
      expect(error.originalError).toBe('Original error');
      expect(error.statusCode).toBe(500);
    });
  });

  describe('Rate limiting', () => {
    it('should handle rate limit status (returns null for now)', async () => {
      const status = await service.getRateLimitStatus();
      expect(status).toBeNull();
    });
  });
});

describe('Integration Tests (Mocked)', () => {
  beforeEach(() => {
    process.env.OPENAI_API_KEY = 'test-key';
  });

  it('should handle complete workflow with valid response', async () => {
    const mockRawAnalysis: RawAnalysis = {
      identified_items: [
        {
          name: 'apple',
          estimated_grams: 180,
          calories_per_100g: 52,
          protein_per_100g: 0.3,
          carbs_per_100g: 14,
          fat_per_100g: 0.2,
          confidence: 0.95
        }
      ],
      analysis_notes: 'Single red apple on white background',
      assumptions_made: ['Estimated medium-sized apple']
    };

    const OpenAI = require('openai').default;
    const mockOpenAI = {
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify(mockRawAnalysis)
              }
            }]
          })
        }
      },
      models: {
        list: jest.fn().mockResolvedValue({ data: [] })
      }
    };
    
    OpenAI.mockImplementation(() => mockOpenAI);

    const service = new OpenAIVisionService();
    
    // Test health check
    const isHealthy = await service.isHealthy();
    expect(isHealthy).toBe(true);

    // Test analysis
    const result = await service.analyzeFood(
      'https://example.com/apple.jpg',
      'url',
      'fresh apple'
    );

    expect(result).toEqual(mockRawAnalysis);
    expect(result.identified_items).toHaveLength(1);
    expect(result.identified_items[0].name).toBe('apple');
    expect(result.identified_items[0].confidence).toBe(0.95);
  });

  it('should handle complex meal analysis', async () => {
    const mockComplexMeal: RawAnalysis = {
      identified_items: [
        {
          name: 'grilled salmon fillet',
          estimated_grams: 120,
          calories_per_100g: 206,
          protein_per_100g: 22,
          carbs_per_100g: 0,
          fat_per_100g: 12,
          confidence: 0.88
        },
        {
          name: 'steamed broccoli',
          estimated_grams: 80,
          calories_per_100g: 34,
          protein_per_100g: 2.8,
          carbs_per_100g: 7,
          fat_per_100g: 0.4,
          confidence: 0.92
        },
        {
          name: 'brown rice',
          estimated_grams: 100,
          calories_per_100g: 111,
          protein_per_100g: 2.6,
          carbs_per_100g: 23,
          fat_per_100g: 0.9,
          confidence: 0.85
        }
      ],
      analysis_notes: 'Balanced meal with protein, vegetables, and complex carbs',
      assumptions_made: [
        'Estimated standard restaurant portions',
        'Assumed minimal cooking oil used',
        'Rice appears to be brown rice based on color and texture'
      ]
    };

    const OpenAI = require('openai').default;
    const mockOpenAI = {
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify(mockComplexMeal)
              }
            }]
          })
        }
      },
      models: {
        list: jest.fn().mockResolvedValue({ data: [] })
      }
    };
    
    OpenAI.mockImplementation(() => mockOpenAI);

    const service = new OpenAIVisionService();
    
    const result = await service.analyzeFood(
      'data:image/jpeg;base64,complex-meal-data',
      'base64',
      'healthy dinner plate'
    );

    expect(result.identified_items).toHaveLength(3);
    expect(result.identified_items.map(item => item.name)).toEqual([
      'grilled salmon fillet',
      'steamed broccoli', 
      'brown rice'
    ]);
    expect(result.assumptions_made).toHaveLength(3);
  });
});