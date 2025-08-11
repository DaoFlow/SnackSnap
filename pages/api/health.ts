import { NextApiRequest, NextApiResponse } from 'next';
import { getOpenAIService, isOpenAIConfigured } from '../../lib/services/openaiService';

interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  environment: string;
  services: {
    openai: {
      status: 'healthy' | 'unhealthy';
      responseTime?: number;
      error?: string;
    };
    demo: {
      status: 'healthy' | 'unhealthy';
      responseTime?: number;
    };
  };
  system: {
    uptime: number;
    memory: {
      used: number;
      total: number;
      percentage: number;
    };
    node_version: string;
  };
  configuration: {
    demo_mode: boolean;
    rate_limit: {
      requests: number;
      window_ms: number;
    };
    max_image_size_mb: number;
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HealthCheckResponse | { error: string }>
) {
  // Only allow GET requests
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const startTime = Date.now();
  const detailed = process.env.HEALTH_CHECK_DETAILED === 'true';

  try {
    // Check OpenAI service health
    let openaiHealth: { status: 'healthy' | 'unhealthy'; responseTime?: number; error?: string } = {
      status: 'unhealthy'
    };

    if (isOpenAIConfigured() && process.env.DEMO_MODE !== 'true') {
      try {
        const openaiStart = Date.now();
        const openaiService = getOpenAIService();
        const isHealthy = await openaiService.isHealthy();
        const openaiResponseTime = Date.now() - openaiStart;
        
        openaiHealth = {
          status: isHealthy ? 'healthy' : 'unhealthy',
          responseTime: openaiResponseTime
        };
      } catch (error) {
        openaiHealth = {
          status: 'unhealthy',
          error: error instanceof Error ? error.message : 'Unknown error'
        };
      }
    } else {
      openaiHealth = {
        status: 'unhealthy',
        error: 'OpenAI API key not configured or demo mode enabled'
      };
    }

    // Check demo service health
    const demoStart = Date.now();
    let demoHealth: { status: 'healthy' | 'unhealthy'; responseTime?: number } = {
      status: 'healthy',
      responseTime: 0
    };

    try {
      // Import and test mock service
      const { getRandomAnalysis } = await import('../../lib/services/mockService');
      const mockResponse = getRandomAnalysis();
      const demoResponseTime = Date.now() - demoStart;
      
      if (mockResponse && mockResponse.items && mockResponse.items.length > 0) {
        demoHealth = {
          status: 'healthy',
          responseTime: demoResponseTime
        };
      } else {
        demoHealth = {
          status: 'unhealthy',
          responseTime: demoResponseTime
        };
      }
    } catch (error) {
      demoHealth = {
        status: 'unhealthy',
        responseTime: Date.now() - demoStart
      };
    }

    // Determine overall health status
    let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
    
    if (openaiHealth.status === 'unhealthy' && demoHealth.status === 'unhealthy') {
      overallStatus = 'unhealthy';
    } else if (openaiHealth.status === 'unhealthy' || demoHealth.status === 'unhealthy') {
      overallStatus = 'degraded';
    }

    // Get system information
    const memoryUsage = process.memoryUsage();
    const totalMemory = memoryUsage.heapTotal + memoryUsage.external;
    const usedMemory = memoryUsage.heapUsed;

    const healthResponse: HealthCheckResponse = {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      services: {
        openai: openaiHealth,
        demo: demoHealth
      },
      system: {
        uptime: process.uptime(),
        memory: {
          used: Math.round(usedMemory / 1024 / 1024), // MB
          total: Math.round(totalMemory / 1024 / 1024), // MB
          percentage: Math.round((usedMemory / totalMemory) * 100)
        },
        node_version: process.version
      },
      configuration: {
        demo_mode: process.env.DEMO_MODE === 'true',
        rate_limit: {
          requests: parseInt(process.env.RATE_LIMIT_REQUESTS || '10'),
          window_ms: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000')
        },
        max_image_size_mb: parseInt(process.env.MAX_IMAGE_SIZE_MB || '10')
      }
    };

    // Set appropriate HTTP status code
    const statusCode = overallStatus === 'healthy' ? 200 : 
                      overallStatus === 'degraded' ? 200 : 503;

    // Add response headers
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    return res.status(statusCode).json(healthResponse);

  } catch (error) {
    console.error('Health check failed:', error);
    
    return res.status(500).json({
      error: 'Health check failed',
      timestamp: new Date().toISOString(),
      details: detailed && error instanceof Error ? error.message : undefined
    } as any);
  }
}