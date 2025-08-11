import { NextApiRequest, NextApiResponse } from 'next';
import { 
  AnalyzeRequest, 
  AnalyzeResponse, 
  ApiError,
  validateAnalyzeRequest,
  ValidationError,
  MathematicalConsistencyError
} from '../../types/index';
import { getRandomAnalysis, getAnalysisForImage } from '../../lib/services/mockService';
import { getOpenAIService, isOpenAIConfigured, OpenAIServiceError } from '../../lib/services/openaiService';
import { formatResponse, createFallbackResponse } from '../../lib/utils/responseFormatter';
import { validateBasicAuth, isDemoAuthRequired, createAuthChallenge } from '../../lib/utils/auth';

/**
 * Food Analysis API Route Handler
 * 
 * Main API endpoint for analyzing food images and returning structured nutritional data.
 * Supports both production mode (OpenAI Vision) and demo mode (mock responses).
 * 
 * Route: POST /api/analyze
 * 
 * Features:
 * - Comprehensive input validation and sanitization
 * - Demo mode switching based on request parameter
 * - Image format validation (base64 and URL support)
 * - Request logging and processing time tracking
 * - Proper HTTP status codes for all scenarios
 * - Rate limiting and error handling
 * - Graceful fallback to demo mode when OpenAI is unavailable
 */

// =============================================================================
// RATE LIMITING CONFIGURATION
// =============================================================================

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

// In-memory rate limiting (for production, use Redis or similar)
const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10; // 10 requests per minute per IP

// =============================================================================
// REQUEST SIZE LIMITS
// =============================================================================

const MAX_REQUEST_SIZE_MB = 10;
const MAX_REQUEST_SIZE_BYTES = MAX_REQUEST_SIZE_MB * 1024 * 1024;

// =============================================================================
// MAIN API HANDLER
// =============================================================================

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<AnalyzeResponse | ApiError>
) {
  const startTime = Date.now();
  const clientIP = getClientIP(req);
  
  // Log incoming request
  console.log(`[${new Date().toISOString()}] ${req.method} /api/analyze from ${clientIP}`);
  
  try {
    // 1. Handle CORS preflight requests
    if (req.method === 'OPTIONS') {
      res.status(200).end();
      return;
    }
    
    // 2. Method validation
    if (req.method !== 'POST') {
      return sendErrorResponse(res, 405, 'Method not allowed', 'Only POST requests are supported');
    }
    
    // 3. Request size validation
    const contentLength = parseInt(req.headers['content-length'] || '0');
    if (contentLength > MAX_REQUEST_SIZE_BYTES) {
      return sendErrorResponse(res, 413, 'Request too large', `Maximum request size is ${MAX_REQUEST_SIZE_MB}MB`);
    }
    
    // 4. Input validation and sanitization (early validation for auth check)
    let validatedRequest: AnalyzeRequest;
    try {
      validatedRequest = validateAnalyzeRequest(req.body);
    } catch (error) {
      return sendErrorResponse(res, 400, 'Invalid request data', error instanceof Error ? error.message : 'Request validation failed');
    }
    
    // 5. Authentication check for demo mode
    if (isDemoAuthRequired(validatedRequest.demoMode)) {
      const authResult = validateBasicAuth(req);
      if (!authResult.authenticated) {
        res.setHeader('WWW-Authenticate', createAuthChallenge());
        return sendErrorResponse(res, 401, 'Authentication required', authResult.error || 'Demo access requires authentication');
      }
    }
    
    // 6. Rate limiting check
    const rateLimitResult = checkRateLimit(clientIP);
    if (!rateLimitResult.allowed) {
      res.setHeader('Retry-After', Math.ceil(rateLimitResult.retryAfter / 1000));
      return sendErrorResponse(res, 429, 'Rate limit exceeded', `Too many requests. Try again in ${Math.ceil(rateLimitResult.retryAfter / 1000)} seconds`);
    }
    
    // 7. Image format validation
    const imageValidationResult = validateImageFormat(validatedRequest.image, validatedRequest.imageType);
    if (!imageValidationResult.valid) {
      return sendErrorResponse(res, 400, 'Invalid image format', imageValidationResult.error || 'Unknown image validation error');
    }
    
    // 8. Process the request
    const response = await processAnalysisRequest(validatedRequest, startTime);
    
    // 9. Add processing time and send response
    const processingTime = Date.now() - startTime;
    const finalResponse: AnalyzeResponse = {
      ...response,
      processingTime
    };
    
    // Log successful response
    console.log(`[${new Date().toISOString()}] Analysis completed in ${processingTime}ms for ${clientIP}`);
    
    res.status(200).json(finalResponse);
    
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Analysis failed for ${clientIP}:`, error);
    
    // Handle different error types with appropriate status codes
    if (error instanceof ValidationError) {
      return sendErrorResponse(res, 400, 'Validation error', error.message);
    }
    
    if (error instanceof MathematicalConsistencyError) {
      return sendErrorResponse(res, 500, 'Processing error', 'Unable to ensure data consistency');
    }
    
    if (error instanceof OpenAIServiceError) {
      // Try fallback to demo mode for OpenAI errors
      try {
        const fallbackResponse = getRandomAnalysis();
        const processingTime = Date.now() - startTime;
        
        console.log(`[${new Date().toISOString()}] Falling back to demo mode for ${clientIP}`);
        
        return res.status(200).json({
          ...fallbackResponse,
          processingTime,
          assumptions: [
            ...fallbackResponse.assumptions,
            'OpenAI service unavailable, using demo response'
          ]
        });
      } catch (fallbackError) {
        return sendErrorResponse(res, 502, 'Service unavailable', 'Analysis service is temporarily unavailable');
      }
    }
    
    // Generic server error
    return sendErrorResponse(res, 500, 'Internal server error', 'An unexpected error occurred during analysis');
  }
}

// =============================================================================
// REQUEST PROCESSING FUNCTIONS
// =============================================================================

/**
 * Processes the analysis request based on mode (demo vs production)
 */
async function processAnalysisRequest(
  request: AnalyzeRequest,
  startTime: number
): Promise<AnalyzeResponse> {
  
  // Demo mode - use mock responses
  if (request.demoMode) {
    console.log('Processing in demo mode');
    
    // Use consistent response for same image, or random for variety
    const mockResponse = request.image.length > 100 
      ? getAnalysisForImage(request.image)
      : getRandomAnalysis();
    
    // Add demo mode indicator to assumptions
    return {
      ...mockResponse,
      assumptions: [
        ...mockResponse.assumptions,
        'Demo mode - using mock analysis data'
      ]
    };
  }
  
  // Production mode - use OpenAI Vision API
  console.log('Processing in production mode');
  
  // Check if OpenAI is configured
  if (!isOpenAIConfigured()) {
    console.log('OpenAI not configured, falling back to demo mode');
    const fallbackResponse = getRandomAnalysis();
    return {
      ...fallbackResponse,
      assumptions: [
        ...fallbackResponse.assumptions,
        'OpenAI API key not configured, using demo response'
      ]
    };
  }
  
  try {
    // Get OpenAI service and analyze the image
    const openaiService = getOpenAIService();
    
    // Perform the analysis
    const rawAnalysis = await openaiService.analyzeFood(
      request.image,
      request.imageType,
      request.hints
    );
    
    // Format the response
    const formattedResponse = formatResponse(rawAnalysis, startTime);
    
    return formattedResponse;
    
  } catch (error) {
    console.error('OpenAI analysis failed:', error);
    
    // Create fallback response for OpenAI failures
    const fallbackResponse = createFallbackResponse(
      error instanceof Error ? error : new Error('Unknown OpenAI error')
    );
    
    return {
      ...fallbackResponse,
      assumptions: [
        ...fallbackResponse.assumptions,
        'OpenAI analysis failed, using fallback response'
      ]
    };
  }
}

// =============================================================================
// VALIDATION FUNCTIONS
// =============================================================================

/**
 * Validates image format and basic structure
 */
function validateImageFormat(image: string, imageType: 'base64' | 'url'): {
  valid: boolean;
  error?: string;
} {
  if (!image || typeof image !== 'string') {
    return { valid: false, error: 'Image data is required' };
  }
  
  if (imageType === 'url') {
    // Validate URL format
    try {
      const url = new URL(image);
      
      // Check protocol
      if (!['http:', 'https:'].includes(url.protocol)) {
        return { valid: false, error: 'Image URL must use HTTP or HTTPS protocol' };
      }
      
      // Basic file extension check
      const pathname = url.pathname.toLowerCase();
      const validExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
      const hasValidExtension = validExtensions.some(ext => pathname.endsWith(ext));
      
      if (!hasValidExtension && !pathname.includes('image')) {
        console.warn('Image URL may not be a valid image file:', pathname);
        // Don't fail validation, just warn - some URLs don't have extensions
      }
      
      return { valid: true };
      
    } catch (error) {
      return { valid: false, error: 'Invalid URL format' };
    }
  }
  
  if (imageType === 'base64') {
    // Validate base64 format
    if (image.startsWith('data:image/')) {
      // Full data URL format
      const base64Match = image.match(/^data:image\/[a-zA-Z]+;base64,(.+)$/);
      if (!base64Match) {
        return { valid: false, error: 'Invalid data URL format' };
      }
      
      const base64Data = base64Match[1];
      if (!isValidBase64(base64Data)) {
        return { valid: false, error: 'Invalid base64 encoding' };
      }
    } else {
      // Raw base64 data
      if (!isValidBase64(image)) {
        return { valid: false, error: 'Invalid base64 encoding' };
      }
    }
    
    return { valid: true };
  }
  
  return { valid: false, error: 'Unknown image type' };
}

/**
 * Validates base64 string format
 */
function isValidBase64(str: string): boolean {
  try {
    // Check if string contains only valid base64 characters
    const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
    if (!base64Regex.test(str)) {
      return false;
    }
    
    // Check if length is valid (must be multiple of 4)
    if (str.length % 4 !== 0) {
      return false;
    }
    
    // Try to decode to verify it's valid base64
    if (typeof Buffer !== 'undefined') {
      Buffer.from(str, 'base64');
    } else {
      atob(str);
    }
    
    return true;
  } catch {
    return false;
  }
}

// =============================================================================
// RATE LIMITING FUNCTIONS
// =============================================================================

/**
 * Checks rate limit for client IP
 */
function checkRateLimit(clientIP: string): {
  allowed: boolean;
  retryAfter: number;
} {
  const now = Date.now();
  const entry = rateLimitMap.get(clientIP);
  
  // Clean up expired entries periodically
  if (Math.random() < 0.1) { // 10% chance to clean up
    cleanupExpiredRateLimits(now);
  }
  
  if (!entry) {
    // First request from this IP
    rateLimitMap.set(clientIP, {
      count: 1,
      resetTime: now + RATE_LIMIT_WINDOW_MS
    });
    return { allowed: true, retryAfter: 0 };
  }
  
  if (now > entry.resetTime) {
    // Window has expired, reset counter
    rateLimitMap.set(clientIP, {
      count: 1,
      resetTime: now + RATE_LIMIT_WINDOW_MS
    });
    return { allowed: true, retryAfter: 0 };
  }
  
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    // Rate limit exceeded
    return {
      allowed: false,
      retryAfter: entry.resetTime - now
    };
  }
  
  // Increment counter
  entry.count++;
  return { allowed: true, retryAfter: 0 };
}

/**
 * Cleans up expired rate limit entries
 */
function cleanupExpiredRateLimits(now: number): void {
  for (const [ip, entry] of rateLimitMap.entries()) {
    if (now > entry.resetTime) {
      rateLimitMap.delete(ip);
    }
  }
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Extracts client IP address from request
 */
function getClientIP(req: NextApiRequest): string {
  // Check various headers for the real IP
  const forwarded = req.headers['x-forwarded-for'];
  const realIP = req.headers['x-real-ip'];
  const remoteAddress = req.socket.remoteAddress;
  
  if (typeof forwarded === 'string') {
    // x-forwarded-for can contain multiple IPs, take the first one
    return forwarded.split(',')[0].trim();
  }
  
  if (typeof realIP === 'string') {
    return realIP;
  }
  
  return remoteAddress || 'unknown';
}

/**
 * Sends standardized error response
 */
function sendErrorResponse(
  res: NextApiResponse<ApiError>,
  statusCode: number,
  error: string,
  message: string,
  details?: unknown
): void {
  const errorResponse: ApiError = {
    error,
    message,
    statusCode,
    ...(details ? { details } : {})
  };
  
  res.status(statusCode).json(errorResponse);
}

// =============================================================================
// CONFIGURATION AND EXPORTS
// =============================================================================

// Configure API route settings
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb', // Maximum request size
    },
    responseLimit: '8mb', // Allow large responses for detailed analysis
  },
};