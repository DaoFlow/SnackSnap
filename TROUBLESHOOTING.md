# SnackSnap Troubleshooting Guide

> Comprehensive guide to resolving common issues with the SnackSnap Food Analysis API

## Quick Diagnostics

### Health Check
```bash
# Check if the API is running
curl http://localhost:3000/api/health

# Expected response
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "services": {
    "openai": { "status": "healthy", "responseTime": 1250 },
    "demo": { "status": "healthy", "responseTime": 15 }
  }
}
```

### Environment Check
```bash
# Verify environment configuration
npm run env:check

# Expected output
Environment check:
NODE_ENV: development
OPENAI_API_KEY: Set
DEMO_MODE: false
```

### Basic API Test
```bash
# Test demo mode (should always work)
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,test",
    "imageType": "base64",
    "demoMode": true
  }'
```

## Error Codes and Solutions

### 400 Bad Request

#### Invalid Request Data
**Error Message**: `"Invalid request data"`

**Causes**:
- Missing required fields (`image`, `imageType`)
- Invalid `imageType` (must be `"base64"` or `"url"`)
- Invalid JSON format

**Solutions**:
```bash
# ✅ Correct request format
curl -X POST /api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...",
    "imageType": "base64"
  }'

# ❌ Common mistakes
# Missing imageType
{"image": "data:image/jpeg;base64,..."}

# Invalid imageType
{"image": "...", "imageType": "invalid"}

# Missing Content-Type header
curl -X POST /api/analyze -d '{...}'  # Missing -H "Content-Type: application/json"
```

#### Invalid Image Format
**Error Message**: `"Invalid image format"` or `"Invalid base64 encoding"`

**Causes**:
- Malformed base64 data
- Missing data URL prefix for base64 images
- Invalid URL format
- Inaccessible image URL

**Solutions**:
```bash
# ✅ Correct base64 format (with data URL prefix)
"image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD..."

# ✅ Correct URL format
"image": "https://example.com/food-image.jpg"

# ❌ Common mistakes
# Missing data URL prefix
"image": "/9j/4AAQSkZJRgABAQAAAQABAAD..."

# Invalid URL
"image": "not-a-valid-url"

# Test URL accessibility
curl -I https://example.com/your-image.jpg
```

#### Hints Too Long
**Error Message**: `"Hints must be 200 characters or less"`

**Solution**:
```bash
# ✅ Keep hints concise
"hints": "medium portion, no sauce"

# ❌ Too long
"hints": "This is a very long description that exceeds the 200 character limit and will cause the API to return an error because it's too verbose and detailed..."
```

### 401 Unauthorized

#### Demo Authentication Required
**Error Message**: `"Authentication required"` or `"Demo access requires authentication"`

**Cause**: Demo mode authentication is enabled (`DEMO_AUTH_REQUIRED=true`)

**Solution**:
```bash
# Use basic authentication
curl -u demo:snacksnap2024 \
  -X POST /api/analyze \
  -H "Content-Type: application/json" \
  -d '{"image":"...","imageType":"base64","demoMode":true}'

# Or disable demo auth in environment
echo "DEMO_AUTH_REQUIRED=false" >> .env.local
```

### 405 Method Not Allowed

**Error Message**: `"Method not allowed"` or `"Only POST requests are supported"`

**Cause**: Using wrong HTTP method

**Solution**:
```bash
# ✅ Correct - use POST
curl -X POST /api/analyze

# ❌ Wrong - GET, PUT, DELETE not supported
curl -X GET /api/analyze
```

### 413 Request Too Large

**Error Message**: `"Request too large"` or `"Maximum request size is 10MB"`

**Cause**: Image or request body exceeds 10MB limit

**Solutions**:
```bash
# Check file size
ls -lh your-image.jpg

# Compress image before encoding
# Using ImageMagick
convert your-image.jpg -quality 85 -resize 1920x1920> compressed-image.jpg

# Using Python
from PIL import Image
img = Image.open('your-image.jpg')
img.save('compressed.jpg', quality=85, optimize=True)

# Using Node.js
const sharp = require('sharp');
await sharp('your-image.jpg')
  .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
  .jpeg({ quality: 85 })
  .toFile('compressed.jpg');
```

### 429 Too Many Requests

**Error Message**: `"Rate limit exceeded"` or `"Too many requests. Try again in X seconds"`

**Cause**: Exceeded 10 requests per minute per IP

**Solutions**:
```bash
# Wait for the retry period (check Retry-After header)
curl -I /api/analyze  # Check headers

# Implement exponential backoff in your client
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function analyzeWithRetry(data, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      
      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After') || 60;
        await sleep(retryAfter * 1000);
        continue;
      }
      
      return await response.json();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await sleep(Math.pow(2, i) * 1000); // Exponential backoff
    }
  }
}
```

### 500 Internal Server Error

#### Processing Error
**Error Message**: `"An unexpected error occurred during analysis"`

**Causes**:
- Schema validation failure
- Mathematical consistency error
- Unexpected data format from OpenAI

**Solutions**:
```bash
# Try demo mode to isolate the issue
curl -X POST /api/analyze \
  -d '{"image":"test","imageType":"base64","demoMode":true}'

# Check server logs
npm run dev  # Check console output

# Enable debug logging
echo "LOG_LEVEL=debug" >> .env.local
```

#### Mathematical Consistency Error
**Error Message**: `"Unable to ensure data consistency"`

**Cause**: Individual food item values don't sum to totals

**Solution**: This is an internal error that triggers automatic fallback to demo mode. If persistent, report as a bug.

### 502 Bad Gateway

#### OpenAI Service Unavailable
**Error Message**: `"Analysis service is temporarily unavailable"`

**Causes**:
- OpenAI API is down
- Invalid API key
- Network connectivity issues
- API quota exceeded

**Solutions**:
```bash
# Check OpenAI API status
curl https://status.openai.com/

# Verify API key
curl https://api.openai.com/v1/models \
  -H "Authorization: Bearer $OPENAI_API_KEY"

# Use demo mode as fallback
curl -X POST /api/analyze \
  -d '{"image":"...","imageType":"base64","demoMode":true}'

# Check API quota
# Visit https://platform.openai.com/usage
```

## Performance Issues

### Slow Response Times

#### Production Mode (>5 seconds)
**Causes**:
- Large image files
- Complex food scenes
- OpenAI API latency
- Network issues

**Solutions**:
```bash
# Optimize image size
# Target: 1-2MB for best balance of quality and speed

# Monitor response times
curl -w "Total time: %{time_total}s\n" \
  -X POST /api/analyze \
  -d '{"image":"...","imageType":"base64"}'

# Use URL instead of base64 for large images
{
  "image": "https://your-cdn.com/optimized-image.jpg",
  "imageType": "url"
}
```

#### Demo Mode (>100ms)
**Cause**: This shouldn't happen - demo mode uses local mock data

**Solution**:
```bash
# Check if demo mode is actually being used
# Look for "Demo mode - using mock analysis data" in assumptions

# Restart the server
npm run dev
```

### Memory Issues

#### High Memory Usage
**Symptoms**: Slow responses, server crashes, out of memory errors

**Solutions**:
```bash
# Monitor memory usage
curl http://localhost:3000/api/health

# Reduce concurrent requests
# Implement request queuing in your client

# Optimize image sizes before sending
# Use streaming for large files
```

## Development Issues

### Environment Setup

#### Missing Dependencies
```bash
# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install

# Check for peer dependency warnings
npm ls
```

#### TypeScript Errors
```bash
# Check TypeScript configuration
npx tsc --noEmit

# Common fixes
npm install --save-dev @types/node
```

#### Build Failures
```bash
# Clear Next.js cache
rm -rf .next

# Rebuild
npm run build

# Check for environment variable issues
npm run env:check
```

### Testing Issues

#### Tests Failing
```bash
# Run tests with verbose output
npm test -- --verbose

# Run specific test file
npm test -- mockService.test.ts

# Update test snapshots if needed
npm test -- --updateSnapshot
```

#### Mock Service Issues
```bash
# Verify mock data is valid
node -e "
const { getRandomAnalysis } = require('./lib/services/mockService');
const { validateAnalyzeResponse } = require('./types/index');
const mock = getRandomAnalysis();
console.log('Mock data valid:', validateAnalyzeResponse(mock));
"
```

## Deployment Issues

### Vercel Deployment

#### Build Failures
```bash
# Check build locally first
npm run build

# Common issues:
# - Missing environment variables
# - TypeScript errors
# - Import/export issues

# Check Vercel logs
vercel logs your-app-url
```

#### Environment Variables Not Set
```bash
# Set via Vercel CLI
vercel env add OPENAI_API_KEY

# Or via Vercel dashboard
# https://vercel.com/your-username/your-app/settings/environment-variables

# Verify deployment
npm run verify:prod
```

#### Function Timeout
**Error**: Function execution timeout

**Causes**:
- OpenAI API taking too long
- Large image processing
- Cold start delays

**Solutions**:
```bash
# Increase timeout in vercel.json
{
  "functions": {
    "pages/api/**/*.ts": {
      "maxDuration": 30
    }
  }
}

# Optimize images before sending
# Use demo mode for testing
```

### Custom Domain Issues

#### SSL Certificate Problems
```bash
# Check certificate status
curl -I https://your-domain.com/api/health

# Verify DNS settings
dig your-domain.com
```

#### CORS Issues
```bash
# Update ALLOWED_ORIGINS environment variable
ALLOWED_ORIGINS=https://your-frontend.com,https://another-domain.com

# Or allow all origins (development only)
ALLOWED_ORIGINS=*
```

## Monitoring and Debugging

### Enable Debug Mode

```bash
# In .env.local
LOG_LEVEL=debug
HEALTH_CHECK_DETAILED=true

# Start with debug logging
npm run dev
```

### Monitor API Usage

```bash
# Create monitoring script
cat > monitor.js << 'EOF'
const interval = setInterval(async () => {
  try {
    const response = await fetch('http://localhost:3000/api/health');
    const health = await response.json();
    console.log(`${new Date().toISOString()} - Status: ${health.status}`);
    console.log(`Memory: ${health.system.memory.percentage}%`);
    console.log(`OpenAI: ${health.services.openai.responseTime}ms`);
  } catch (error) {
    console.error('Health check failed:', error.message);
  }
}, 30000); // Check every 30 seconds

// Stop monitoring after 10 minutes
setTimeout(() => {
  clearInterval(interval);
  console.log('Monitoring stopped');
}, 600000);
EOF

node monitor.js
```

### Performance Profiling

```bash
# Profile API response times
cat > profile.js << 'EOF'
const testData = {
  image: "data:image/jpeg;base64,test",
  imageType: "base64",
  demoMode: true
};

async function profileAPI() {
  const times = [];
  
  for (let i = 0; i < 10; i++) {
    const start = Date.now();
    
    try {
      const response = await fetch('http://localhost:3000/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testData)
      });
      
      const result = await response.json();
      const end = Date.now();
      
      times.push(end - start);
      console.log(`Request ${i + 1}: ${end - start}ms`);
    } catch (error) {
      console.error(`Request ${i + 1} failed:`, error.message);
    }
  }
  
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`Average response time: ${avg.toFixed(2)}ms`);
}

profileAPI();
EOF

node profile.js
```

## Getting Help

### Before Reporting Issues

1. **Check this troubleshooting guide**
2. **Verify your environment setup**: `npm run env:check`
3. **Test with demo mode**: Isolate API vs OpenAI issues
4. **Check the health endpoint**: `curl /api/health`
5. **Review recent changes**: Git history, environment changes

### Reporting Bugs

Include this information:
- **Environment**: OS, Node.js version, npm version
- **Configuration**: Relevant environment variables (redact secrets)
- **Error message**: Full error text and stack trace
- **Steps to reproduce**: Minimal example
- **Expected vs actual behavior**
- **Health check output**: `curl /api/health`

### Support Channels

- 📖 [Main Documentation](./README.md)
- 📋 [API Documentation](./API_DOCUMENTATION.md)
- 🚀 [Deployment Guide](./DEPLOYMENT.md)
- 🐛 [Issue Tracker](https://github.com/your-username/snacksnap/issues)
- 💬 [Discussions](https://github.com/your-username/snacksnap/discussions)
- 📧 Email: support@snacksnap.dev

---

**Need immediate help?** Try demo mode first: `{"demoMode": true}` - it should always work!