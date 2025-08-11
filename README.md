# SnackSnap 🍎📸

> Open-source, multimodal AI tool that transforms any food photo into structured, calorie-aware nutrition data in seconds.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-username/snacksnap)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-000000?logo=next.js&logoColor=white)](https://nextjs.org/)

**Perfect for hackathons, nutrition apps, health tech startups, and AI showcases.**

## ✨ Features

- **📸 Photo Analysis**: Upload food images via base64 or URL
- **🎯 Accurate Nutrition**: Get calories, macros, and portion sizes
- **🔄 Demo Mode**: Offline mock responses for presentations
- **⚡ Fast Response**: < 5s production, < 100ms demo mode
- **🛡️ Privacy-First**: No mandatory data storage
- **🔧 Developer-Friendly**: Strict JSON schema, comprehensive error handling
- **📊 Health Monitoring**: Built-in health checks and monitoring

## 🚀 Quick Start

### Local Development

1. **Clone and install**
   ```bash
   git clone <your-repo-url>
   cd snacksnap
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your OpenAI API key
   ```

3. **Start development server**
   ```bash
   npm run dev
   ```

4. **Test the API**
   ```bash
   # Health check
   curl http://localhost:3000/api/health
   
   # Demo mode test
   npm run test:api
   ```

### Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for comprehensive deployment instructions.

**Quick Vercel Deploy:**
```bash
npm install -g vercel
vercel --prod
```

## 📋 API Reference

### Quick API Overview

| Endpoint | Method | Purpose | Auth Required |
|----------|--------|---------|---------------|
| `/api/analyze` | POST | Analyze food images | Demo mode only* |
| `/api/health` | GET | System health check | No |

*Authentication only required when `DEMO_AUTH_REQUIRED=true`

### POST /api/analyze

Analyze food images and return structured nutritional data.

**Request Schema:**
```typescript
{
  image: string;           // base64 or URL
  imageType: 'base64' | 'url';
  hints?: string;          // optional, max 200 chars
  demoMode?: boolean;      // default: false
}
```

**Response Schema:**
```typescript
{
  items: FoodItem[];       // max 6 items
  total: NutritionTotals;  // sum of all items
  assumptions: string[];   // max 10 assumptions
  notes: string;           // max 200 chars
  processingTime?: number; // milliseconds
}
```

**Example Request:**
```bash
curl -X POST /api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...",
    "imageType": "base64",
    "hints": "medium portion, no sauce"
  }'
```

**Example Response:**
```json
{
  "items": [
    {
      "name": "grilled chicken breast",
      "portion_grams": 150,
      "calories_kcal": 165,
      "macros": { "protein_g": 31, "carbs_g": 0, "fat_g": 4 },
      "confidence": 0.85
    }
  ],
  "total": {
    "calories_kcal": 165,
    "macros": { "protein_g": 31, "carbs_g": 0, "fat_g": 4 }
  },
  "assumptions": ["Estimated medium-sized chicken breast"],
  "notes": "Single protein item identified",
  "processingTime": 2847
}
```

### GET /api/health

System health and status monitoring.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "services": {
    "openai": { "status": "healthy", "responseTime": 1250 },
    "demo": { "status": "healthy", "responseTime": 15 }
  },
  "system": {
    "uptime": 3600,
    "memory": { "used": 45, "total": 128, "percentage": 35 }
  }
}
```

### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Bad Request | Invalid request data |
| 401 | Unauthorized | Demo auth required |
| 405 | Method Not Allowed | Only POST supported |
| 413 | Request Too Large | Image >10MB |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Processing error |
| 502 | Bad Gateway | OpenAI unavailable |

**📖 [Complete API Documentation](./API_DOCUMENTATION.md)**

## 🔧 Configuration

### Environment Variables

Copy `.env.example` to `.env.local` and configure:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | Yes* | - | OpenAI API key for GPT-4 Vision |
| `NODE_ENV` | No | `development` | Application environment |
| `DEMO_MODE` | No | `false` | Enable mock responses globally |
| `RATE_LIMIT_REQUESTS` | No | `10` | Requests per minute per IP |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate limit window (1 minute) |
| `API_TIMEOUT_MS` | No | `30000` | OpenAI API timeout |
| `MAX_IMAGE_SIZE_MB` | No | `10` | Maximum image size |
| `DEMO_AUTH_REQUIRED` | No | `false` | Enable demo authentication |
| `DEMO_USERNAME` | No | `demo` | Demo mode username |
| `DEMO_PASSWORD` | No | `snacksnap2024` | Demo mode password |
| `ALLOWED_ORIGINS` | No | `*` | CORS allowed origins |
| `HEALTH_CHECK_DETAILED` | No | `true` | Detailed health info |
| `LOG_LEVEL` | No | `info` | Logging level |

*Required for production mode. Demo mode works without API key.

### Complete Environment Setup

```bash
# Copy example environment file
cp .env.example .env.local

# Edit with your configuration
nano .env.local

# Verify configuration
npm run env:check
```

### Demo Mode

Perfect for presentations, hackathons, or testing:

```bash
# Enable globally
DEMO_MODE=true

# Or per request
curl -X POST /api/analyze -d '{"demoMode": true, ...}'
```

## 💡 Usage Examples

### JavaScript/Node.js

```javascript
const analyzeFood = async (imageData, imageType = 'base64') => {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image: imageData,
      imageType: imageType,
      hints: 'medium portion'
    })
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(`API Error: ${error.message}`);
  }
  
  return await response.json();
};

// Usage
const result = await analyzeFood('data:image/jpeg;base64,...', 'base64');
console.log(`Total calories: ${result.total.calories_kcal} kcal`);
```

### Python

```python
import requests
import base64

def analyze_food(image_path, hints=None):
    with open(image_path, 'rb') as f:
        image_data = base64.b64encode(f.read()).decode('utf-8')
        image_data = f"data:image/jpeg;base64,{image_data}"
    
    response = requests.post('/api/analyze', json={
        'image': image_data,
        'imageType': 'base64',
        'hints': hints
    })
    
    response.raise_for_status()
    return response.json()

# Usage
result = analyze_food('./food-photo.jpg', 'large portion')
print(f"Total calories: {result['total']['calories_kcal']} kcal")
```

### React Component

```jsx
import React, { useState } from 'react';

const FoodAnalyzer = () => {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const analyzeImage = async (file) => {
    setLoading(true);
    const base64 = await fileToBase64(file);
    
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: base64,
        imageType: 'base64'
      })
    });

    const result = await response.json();
    setResult(result);
    setLoading(false);
  };

  return (
    <div>
      <input type="file" onChange={(e) => analyzeImage(e.target.files[0])} />
      {loading && <p>Analyzing...</p>}
      {result && (
        <div>
          <h3>Results: {result.total.calories_kcal} kcal</h3>
          {result.items.map((item, i) => (
            <p key={i}>{item.name}: {item.calories_kcal} kcal</p>
          ))}
        </div>
      )}
    </div>
  );
};
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch

# API testing
npm run test:api

# Verify deployment
npm run verify:local
npm run verify:prod

# Health check
npm run health
```

### Test Coverage

- ✅ Unit tests for all services (>80% coverage)
- ✅ Integration tests for API workflow
- ✅ Schema validation tests
- ✅ Error handling tests
- ✅ Security tests (rate limiting, input validation)
- ✅ Performance tests (<5s prod, <100ms demo)

### Manual Testing

```bash
# Demo mode test
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"image":"test","imageType":"base64","demoMode":true}'

# Health check
curl http://localhost:3000/api/health

# Rate limit test (will trigger 429 after 10 requests)
for i in {1..12}; do
  echo "Request $i:"
  curl -X POST http://localhost:3000/api/analyze \
    -H "Content-Type: application/json" \
    -d '{"image":"test","imageType":"base64","demoMode":true}' \
    -w "Status: %{http_code}\n"
done
```

## 📊 Monitoring

### Health Monitoring

Monitor your deployment with the built-in health endpoint:

```bash
# Check system status
curl https://your-app.vercel.app/api/health

# Automated monitoring
node scripts/verify-deployment.js https://your-app.vercel.app
```

### Performance Metrics

- **Response Time**: < 5s (production), < 100ms (demo)
- **Rate Limiting**: 10 requests/minute per IP
- **Uptime Target**: 99% (with demo fallback)
- **Memory Usage**: Monitored via health endpoint

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Client App    │───▶│   /api/analyze   │───▶│  OpenAI Vision  │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌──────────────────┐
                       │   Demo Service   │
                       │  (Mock Responses)│
                       └──────────────────┘
                                │
                                ▼
                       ┌──────────────────┐
                       │Response Formatter│
                       │ (Schema + Math)  │
                       └──────────────────┘
```

### Key Components

- **API Route Handler**: Input validation, routing, error handling
- **OpenAI Vision Service**: GPT-4 Vision integration with retry logic
- **Mock Data Service**: Offline demo functionality
- **Response Formatter**: Schema validation and mathematical consistency
- **Health Monitor**: System status and performance tracking

## 🔒 Security

- **Rate Limiting**: 10 requests/minute per IP
- **Input Validation**: Comprehensive request sanitization
- **CORS Protection**: Configurable origin restrictions
- **Request Size Limits**: 10MB maximum
- **Error Handling**: No sensitive data in error responses
- **Authentication**: Optional basic auth for demo mode
- **Headers**: Security headers (XSS protection, content type options)

## 🔧 Troubleshooting

### Common Issues

#### "OpenAI API key not configured"
```bash
# Solution: Set your API key
echo "OPENAI_API_KEY=your_key_here" >> .env.local

# Or use demo mode
curl -X POST /api/analyze -d '{"image":"test","imageType":"base64","demoMode":true}'
```

#### "Rate limit exceeded" (429 Error)
```bash
# Wait for the retry period (shown in error message)
# Or implement exponential backoff in your client

# Check current rate limit status
curl -I http://localhost:3000/api/analyze
```

#### "Invalid image format" (400 Error)
```bash
# Ensure base64 images include proper data URL prefix
# ✅ Correct: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD..."
# ❌ Wrong: "/9j/4AAQSkZJRgABAQAAAQABAAD..."

# Verify image URLs are accessible
curl -I https://example.com/your-image.jpg
```

#### "Request too large" (413 Error)
```bash
# Compress images before sending (max 10MB)
# Use image optimization tools or resize images

# Check file size
ls -lh your-image.jpg
```

#### Slow response times
```bash
# Use demo mode for faster responses (<100ms)
curl -X POST /api/analyze -d '{"demoMode":true,...}'

# Production responses typically take 2-5 seconds
# Monitor with processing time in response
```

#### Deployment issues
```bash
# Verify environment variables are set
npm run env:check

# Check deployment status
npm run verify:prod

# View logs
vercel logs your-app-url
```

### Debug Mode

Enable detailed logging:
```bash
# In .env.local
LOG_LEVEL=debug
HEALTH_CHECK_DETAILED=true

# Check logs
npm run dev
# Then make requests and check console output
```

### Performance Optimization

```bash
# Monitor response times
curl -w "@curl-format.txt" -X POST /api/analyze -d '{...}'

# Create curl-format.txt:
echo "     time_namelookup:  %{time_namelookup}\n
      time_connect:  %{time_connect}\n
   time_appconnect:  %{time_appconnect}\n
  time_pretransfer:  %{time_pretransfer}\n
     time_redirect:  %{time_redirect}\n
time_starttransfer:  %{time_starttransfer}\n
                   ----------\n
        time_total:  %{time_total}\n" > curl-format.txt
```

### Error Code Reference

| Code | Meaning | Solution |
|------|---------|----------|
| 400 | Bad Request | Check request format and required fields |
| 401 | Unauthorized | Provide demo credentials if auth required |
| 405 | Method Not Allowed | Use POST method for /api/analyze |
| 413 | Request Too Large | Reduce image size (<10MB) |
| 429 | Too Many Requests | Wait and retry, implement rate limiting |
| 500 | Internal Server Error | Check logs, try demo mode |
| 502 | Bad Gateway | OpenAI service issue, will auto-fallback |

## 📚 Documentation

- 📋 **[Complete API Documentation](./API_DOCUMENTATION.md)** - Detailed API reference with schemas and examples
- 💻 **[Code Examples](./CODE_EXAMPLES.md)** - Implementation examples in JavaScript, Python, React, PHP, Go, and more
- 🔧 **[Troubleshooting Guide](./TROUBLESHOOTING.md)** - Common issues and solutions
- 🚀 **[Deployment Guide](./DEPLOYMENT.md)** - Production deployment instructions

### Getting Help

- 🐛 [Issue Tracker](https://github.com/your-username/snacksnap/issues)
- 💬 [Discussions](https://github.com/your-username/snacksnap/discussions)
- 📧 Email: support@snacksnap.dev

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes and add tests
4. Ensure all tests pass: `npm test`
5. Commit your changes: `git commit -m 'Add amazing feature'`
6. Push to the branch: `git push origin feature/amazing-feature`
7. Open a Pull Request

### Development Guidelines

- Follow TypeScript best practices
- Maintain >80% test coverage
- Update documentation for new features
- Ensure all tests pass before submitting PR

## 📄 License

This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- OpenAI for GPT-4 Vision API
- Vercel for hosting platform
- Next.js team for the framework
- Zod for schema validation

## 📞 Support

- 📖 [Documentation](./DEPLOYMENT.md)
- 🐛 [Issue Tracker](https://github.com/your-username/snacksnap/issues)
- 💬 [Discussions](https://github.com/your-username/snacksnap/discussions)

---

**Made with ❤️ for the open-source community**

*Transform any food photo into structured nutrition data in seconds!*