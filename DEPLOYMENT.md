# SnackSnap Deployment Guide

This guide covers deploying SnackSnap to various platforms, with a focus on Vercel as the primary deployment target.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [Vercel Deployment](#vercel-deployment)
- [Local Development](#local-development)
- [Health Monitoring](#health-monitoring)
- [Troubleshooting](#troubleshooting)

## Prerequisites

Before deploying SnackSnap, ensure you have:

1. **Node.js 18+** installed locally
2. **OpenAI API Key** (get from [OpenAI Platform](https://platform.openai.com/api-keys))
3. **Vercel Account** (free tier available at [vercel.com](https://vercel.com))
4. **Git repository** with your SnackSnap code

## Environment Variables

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `OPENAI_API_KEY` | OpenAI API key for GPT-4 Vision | `sk-...` |
| `NODE_ENV` | Application environment | `production` |

### Optional Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DEMO_MODE` | `false` | Enable mock responses instead of OpenAI |
| `RATE_LIMIT_REQUESTS` | `10` | Requests per time window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window (1 minute) |
| `API_TIMEOUT_MS` | `30000` | OpenAI API timeout |
| `MAX_IMAGE_SIZE_MB` | `10` | Maximum image upload size |
| `DEMO_AUTH_REQUIRED` | `false` | Enable basic auth for demo |
| `DEMO_USERNAME` | `demo` | Demo username |
| `DEMO_PASSWORD` | `snacksnap2024` | Demo password |
| `ALLOWED_ORIGINS` | `*` | CORS allowed origins |
| `HEALTH_CHECK_DETAILED` | `true` | Include detailed health info |
| `LOG_LEVEL` | `info` | Logging level |

## Vercel Deployment

### Method 1: Vercel CLI (Recommended)

1. **Install Vercel CLI**
   ```bash
   npm install -g vercel
   ```

2. **Login to Vercel**
   ```bash
   vercel login
   ```

3. **Deploy from project directory**
   ```bash
   cd snacksnap
   vercel --prod
   ```

4. **Set environment variables**
   ```bash
   vercel env add OPENAI_API_KEY
   # Enter your OpenAI API key when prompted
   
   vercel env add NODE_ENV
   # Enter: production
   ```

5. **Redeploy with environment variables**
   ```bash
   vercel --prod
   ```

### Method 2: GitHub Integration

1. **Connect GitHub repository to Vercel**
   - Go to [vercel.com/dashboard](https://vercel.com/dashboard)
   - Click "New Project"
   - Import your GitHub repository

2. **Configure environment variables**
   - In project settings, go to "Environment Variables"
   - Add all required variables from the table above

3. **Deploy**
   - Push to your main branch
   - Vercel will automatically deploy

### Method 3: Manual Upload

1. **Build the project locally**
   ```bash
   npm run build
   ```

2. **Deploy build output**
   ```bash
   vercel --prod --prebuilt
   ```

## Local Development

### Setup

1. **Clone and install dependencies**
   ```bash
   git clone <your-repo-url>
   cd snacksnap
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your actual values
   ```

3. **Start development server**
   ```bash
   npm run dev
   ```

4. **Test the API**
   ```bash
   curl http://localhost:3000/api/health
   ```

### Development Scripts

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Start production server locally
npm run start

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

## Health Monitoring

### Health Check Endpoint

The `/api/health` endpoint provides comprehensive system status:

```bash
curl https://your-app.vercel.app/api/health
```

**Response Example:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "version": "1.0.0",
  "environment": "production",
  "services": {
    "openai": {
      "status": "healthy",
      "responseTime": 1250
    },
    "demo": {
      "status": "healthy",
      "responseTime": 15
    }
  },
  "system": {
    "uptime": 3600,
    "memory": {
      "used": 45,
      "total": 128,
      "percentage": 35
    },
    "node_version": "v18.17.0"
  },
  "configuration": {
    "demo_mode": false,
    "rate_limit": {
      "requests": 10,
      "window_ms": 60000
    },
    "max_image_size_mb": 10
  }
}
```

### Status Codes

- **200**: Healthy or degraded (partial functionality)
- **503**: Unhealthy (service unavailable)
- **500**: Health check failed

### Monitoring Integration

You can integrate the health endpoint with monitoring services:

**Uptime Robot:**
- Monitor URL: `https://your-app.vercel.app/api/health`
- Check interval: 5 minutes
- Alert on non-200 status codes

**Pingdom:**
- HTTP check on `/api/health`
- Keyword monitoring for `"status": "healthy"`

## Testing Deployment

### 1. Health Check
```bash
curl https://your-app.vercel.app/api/health
```

### 2. Demo Mode Test
```bash
curl -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ...",
    "imageType": "base64",
    "demoMode": true
  }'
```

### 3. Production Mode Test (requires OpenAI API key)
```bash
curl -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "https://example.com/food-image.jpg",
    "imageType": "url"
  }'
```

## Troubleshooting

### Common Issues

#### 1. OpenAI API Key Not Working
- **Symptom**: Health check shows OpenAI as unhealthy
- **Solution**: 
  - Verify API key is correct
  - Check OpenAI account has credits
  - Ensure key has proper permissions

#### 2. Rate Limiting Issues
- **Symptom**: 429 errors in production
- **Solution**:
  - Increase `RATE_LIMIT_REQUESTS`
  - Implement client-side retry logic
  - Consider upgrading OpenAI plan

#### 3. Memory Issues
- **Symptom**: Function timeouts or memory errors
- **Solution**:
  - Reduce `MAX_IMAGE_SIZE_MB`
  - Optimize image processing
  - Monitor memory usage via health endpoint

#### 4. CORS Issues
- **Symptom**: Browser blocks API requests
- **Solution**:
  - Update `ALLOWED_ORIGINS` environment variable
  - Check vercel.json CORS configuration

### Debug Mode

Enable detailed logging by setting:
```bash
LOG_LEVEL=debug
HEALTH_CHECK_DETAILED=true
```

### Vercel Logs

View deployment logs:
```bash
vercel logs your-app-url
```

### Support

For deployment issues:
1. Check the [health endpoint](#health-check-endpoint)
2. Review Vercel function logs
3. Test locally with same environment variables
4. Check OpenAI API status page

## Security Considerations

### Production Checklist

- [ ] OpenAI API key stored securely in environment variables
- [ ] `HEALTH_CHECK_DETAILED=false` in production
- [ ] Rate limiting configured appropriately
- [ ] CORS origins restricted to your domains
- [ ] Demo authentication enabled if needed
- [ ] Regular security updates applied

### Environment Variable Security

- Never commit `.env` files to version control
- Use Vercel's environment variable encryption
- Rotate API keys regularly
- Monitor API usage for anomalies

## Performance Optimization

### Vercel Configuration

The included `vercel.json` optimizes for:
- 30-second function timeout
- Proper caching headers
- Security headers
- Regional deployment (US East)

### Monitoring Performance

- Use health endpoint to monitor response times
- Set up alerts for degraded performance
- Monitor OpenAI API usage and costs

## Scaling Considerations

### Traffic Growth

- Monitor rate limiting effectiveness
- Consider implementing request queuing
- Upgrade OpenAI plan as needed
- Implement caching for common requests

### Cost Management

- Monitor OpenAI API usage
- Implement usage analytics
- Consider implementing user quotas
- Use demo mode for development/testing