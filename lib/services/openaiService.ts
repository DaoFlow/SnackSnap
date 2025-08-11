import OpenAI from 'openai';
import { RawAnalysis, validateRawAnalysis } from '../../types';

/**
 * OpenAI Vision Service for food analysis
 * Integrates with GPT-4 Vision API to analyze food images
 */
export class OpenAIVisionService {
  private client: OpenAI;
  private readonly maxRetries: number = 3;
  private readonly retryDelay: number = 1000; // 1 second
  private readonly timeout: number;

  constructor() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    this.client = new OpenAI({
      apiKey,
      timeout: parseInt(process.env.API_TIMEOUT_MS || '30000'),
    });

    this.timeout = parseInt(process.env.API_TIMEOUT_MS || '30000');
  }

  /**
   * Analyzes a food image using GPT-4 Vision
   * @param image - Base64 encoded image or image URL
   * @param imageType - Type of image input ('base64' or 'url')
   * @param hints - Optional text hints for analysis
   * @returns Raw analysis data
   */
  async analyzeFood(
    image: string, 
    imageType: 'base64' | 'url', 
    hints?: string
  ): Promise<RawAnalysis> {
    const startTime = Date.now();
    
    try {
      const imageUrl = this.formatImageForAPI(image, imageType);
      const prompt = this.buildAnalysisPrompt(hints);
      
      const response = await this.makeAPICallWithRetry(imageUrl, prompt);
      
      // Parse and validate the response
      const rawAnalysis = this.parseOpenAIResponse(response);
      const validatedAnalysis = validateRawAnalysis(rawAnalysis);
      
      console.log(`OpenAI Vision analysis completed in ${Date.now() - startTime}ms`);
      return validatedAnalysis;
      
    } catch (error) {
      console.error('OpenAI Vision analysis failed:', error);
      
      // Re-throw OpenAIServiceError as-is to preserve specific error messages
      if (error instanceof OpenAIServiceError) {
        throw error;
      }
      
      // Wrap other errors
      throw new OpenAIServiceError(
        'Failed to analyze food image',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  /**
   * Checks if the OpenAI API is healthy and accessible
   * @returns Promise<boolean> - true if healthy, false otherwise
   */
  async isHealthy(): Promise<boolean> {
    try {
      // Make a simple API call to check connectivity
      await this.client.models.list();
      return true;
    } catch (error) {
      console.error('OpenAI API health check failed:', error);
      return false;
    }
  }

  /**
   * Formats image data for OpenAI API consumption
   */
  private formatImageForAPI(image: string, imageType: 'base64' | 'url'): string {
    if (imageType === 'url') {
      // Validate URL format
      try {
        new URL(image);
        return image;
      } catch {
        throw new OpenAIServiceError('Invalid image URL format');
      }
    } else {
      // Handle base64 - ensure proper format
      if (!image.startsWith('data:image/')) {
        // Add data URL prefix if missing
        return `data:image/jpeg;base64,${image}`;
      }
      return image;
    }
  }

  /**
   * Builds the structured prompt for consistent food analysis
   */
  private buildAnalysisPrompt(hints?: string): string {
    const basePrompt = `You are a professional nutritionist analyzing food images. Your task is to identify all visible food items and provide accurate nutritional information.

ANALYSIS REQUIREMENTS:
1. Identify up to 6 distinct food components in the image
2. For each component, estimate:
   - Generic name (lowercase, no brand names)
   - Portion size in grams
   - Nutritional values per 100g (calories, protein, carbs, fat)
   - Confidence level (0-1)

3. Provide analysis notes and document any assumptions made

NAMING CONVENTIONS:
- Use generic, lowercase names (e.g., "grilled chicken breast", "white rice", "mixed salad")
- Avoid brand names, restaurant names, or fantasy dish names
- Be descriptive but concise

PORTION ESTIMATION:
- Estimate realistic portion sizes based on visual cues
- Consider standard serving sizes and plate proportions
- Account for cooking methods that affect weight (e.g., grilled vs fried)

NUTRITIONAL ACCURACY:
- Use standard nutritional databases (USDA, etc.)
- Account for cooking methods affecting nutritional content
- Be conservative with estimates when uncertain`;

    const hintsSection = hints ? `\n\nUSER HINTS: ${hints}\nPlease incorporate these hints into your analysis.` : '';

    const responseFormat = `\n\nRESPONSE FORMAT:
Return a JSON object with this exact structure:
{
  "identified_items": [
    {
      "name": "food item name",
      "estimated_grams": 150,
      "calories_per_100g": 165,
      "protein_per_100g": 31,
      "carbs_per_100g": 0,
      "fat_per_100g": 3.6,
      "confidence": 0.85
    }
  ],
  "analysis_notes": "Brief description of what you see and how you analyzed it",
  "assumptions_made": ["assumption 1", "assumption 2"]
}`;

    return basePrompt + hintsSection + responseFormat;
  }

  /**
   * Makes API call with retry logic
   */
  private async makeAPICallWithRetry(imageUrl: string, prompt: string): Promise<any> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        console.log(`OpenAI API call attempt ${attempt}/${this.maxRetries}`);
        
        const response = await this.client.chat.completions.create({
          model: "gpt-4-vision-preview", // Using GPT-4 Vision as GPT-5 Vision isn't available yet
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: prompt
                },
                {
                  type: "image_url",
                  image_url: {
                    url: imageUrl,
                    detail: "high"
                  }
                }
              ]
            }
          ],
          max_tokens: 1000,
          temperature: 0.1, // Low temperature for consistent results
          response_format: { type: "json_object" }
        });

        return response;

      } catch (error) {
        lastError = error as Error;
        console.error(`OpenAI API call attempt ${attempt} failed:`, error);

        // Check if it's a rate limit error
        if (this.isRateLimitError(error)) {
          const waitTime = this.calculateBackoffDelay(attempt);
          console.log(`Rate limited. Waiting ${waitTime}ms before retry...`);
          await this.sleep(waitTime);
          continue;
        }

        // Check if it's a retryable error
        if (!this.isRetryableError(error)) {
          throw new OpenAIServiceError(
            'Failed to analyze food image',
            error instanceof Error ? error.message : 'Unknown error'
          );
        }

        // Wait before retry for other errors
        if (attempt < this.maxRetries) {
          await this.sleep(this.retryDelay * attempt);
        }
      }
    }

    throw new OpenAIServiceError(
      `Failed after ${this.maxRetries} attempts`,
      lastError?.message || 'Unknown error'
    );
  }

  /**
   * Parses OpenAI response and extracts the analysis data
   */
  private parseOpenAIResponse(response: any): RawAnalysis {
    if (!response.choices || response.choices.length === 0) {
      throw new OpenAIServiceError('No response choices received from OpenAI');
    }

    const content = response.choices[0].message?.content;
    if (!content) {
      throw new OpenAIServiceError('No content in OpenAI response');
    }

    try {
      const parsed = JSON.parse(content);
      return parsed as RawAnalysis;
    } catch (error) {
      console.error('Failed to parse OpenAI response:', content);
      throw new OpenAIServiceError('Invalid JSON response from OpenAI');
    }
  }

  /**
   * Checks if an error is rate limit related
   */
  private isRateLimitError(error: any): boolean {
    return error?.status === 429 || 
           error?.code === 'rate_limit_exceeded' ||
           error?.message?.includes('rate limit');
  }

  /**
   * Checks if an error is retryable
   */
  private isRetryableError(error: any): boolean {
    const retryableStatuses = [429, 500, 502, 503, 504];
    return retryableStatuses.includes(error?.status) ||
           error?.code === 'timeout' ||
           error?.message?.includes('timeout');
  }

  /**
   * Calculates exponential backoff delay
   */
  private calculateBackoffDelay(attempt: number): number {
    const baseDelay = 1000; // 1 second
    const maxDelay = 30000; // 30 seconds
    const delay = Math.min(baseDelay * Math.pow(2, attempt - 1), maxDelay);
    
    // Add jitter to prevent thundering herd
    return delay + Math.random() * 1000;
  }

  /**
   * Sleep utility for delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Gets current rate limit status (if available)
   */
  async getRateLimitStatus(): Promise<{
    remaining: number;
    resetTime: Date;
  } | null> {
    // This would require storing rate limit headers from previous requests
    // For now, return null as OpenAI doesn't provide a dedicated endpoint
    return null;
  }
}

/**
 * Custom error class for OpenAI service errors
 */
export class OpenAIServiceError extends Error {
  constructor(
    message: string,
    public readonly originalError?: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'OpenAIServiceError';
  }
}

/**
 * Factory function to create OpenAI service instance
 * Handles environment validation and service initialization
 */
export function createOpenAIService(): OpenAIVisionService {
  try {
    return new OpenAIVisionService();
  } catch (error) {
    console.error('Failed to initialize OpenAI service:', error);
    throw error;
  }
}

/**
 * Singleton instance for reuse across the application
 */
let openaiServiceInstance: OpenAIVisionService | null = null;

/**
 * Gets or creates the OpenAI service singleton
 */
export function getOpenAIService(): OpenAIVisionService {
  if (!openaiServiceInstance) {
    openaiServiceInstance = createOpenAIService();
  }
  return openaiServiceInstance;
}

/**
 * Utility function to check if OpenAI service is configured
 */
export function isOpenAIConfigured(): boolean {
  return !!process.env.OPENAI_API_KEY;
}