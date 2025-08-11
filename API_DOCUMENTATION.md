# SnackSnap API Documentation

> Complete API reference for the SnackSnap Food Analysis API

## Table of Contents

- [Overview](#overview)
- [Authentication](#authentication)
- [Endpoints](#endpoints)
- [Request/Response Formats](#requestresponse-formats)
- [Error Handling](#error-handling)
- [Rate Limiting](#rate-limiting)
- [Code Examples](#code-examples)
- [Testing](#testing)

## Overview

The SnackSnap API provides AI-powered food analysis from images. Send a photo of food and receive structured nutritional data including calories, macronutrients, and portion sizes.

**Base URL**: `https://your-app.vercel.app` (or `http://localhost:3000` for local development)

**API Version**: v1.0
**Content-Type**: `application/json`
**Response Format**: JSON

### Key Features

- **Multi-format Image Support**: Base64 encoded images or URLs
- **Demo Mode**: Mock responses for testing and presentations
- **Structured Data**: Up to 6 food components with detailed nutrition
- **Mathematical Consistency**: Individual values always sum to totals
- **Confidence Scoring**: Reliability indicators for each food item
- **Transparency**: Documented assumptions and analysis notes

## Authentication

### Demo Mode Authentication

When demo mode authentication is enabled (`DEMO_AUTH_REQUIRED=true`), use HTTP Basic Authentication:

```
Username: demo
Password: snacksnap2024
```

**Example:**
```bash
curl -u demo:snacksnap2024 -X POST /api/analyze
```

### Production Mode

No authentication required for the API itself. OpenAI API key is configured server-side.

## Endpoints

### POST /api/analyze

Analyzes food images and returns structured nutritional data.

**URL**: `/api/analyze`
**Method**: `POST`
**Content-Type**: `application/json`

#### Request Body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `image` | string | Yes | Base64 encoded image or image URL |
| `imageType` | string | Yes | Either `"base64"` or `"url"` |
| `hints` | string | No | Optional text hints (max 200 chars) |
| `demoMode` | boolean | No | Enable mock responses (default: false) |

#### Response Body

| Field | Type | Description |
|-------|------|-------------|
| `items` | FoodItem[] | Array of food components (max 6) |
| `total` | NutritionTotals | Sum of all nutritional values |
| `assumptions` | string[] | Analysis assumptions (max 10) |
| `notes` | string | Additional context (max 200 chars) |
| `processingTime` | number | Processing time in milliseconds |

### GET /api/health

System health and status monitoring.

**URL**: `/api/health`
**Method**: `GET`

#### Response Body

| Field | Type | Description |
|-------|------|-------------|
| `status` | string | Overall system status |
| `timestamp` | string | ISO timestamp |
| `services` | object | Individual service statuses |
| `system` | object | System metrics |
## Request/Response Formats

### FoodItem Schema

```typescript
interface FoodItem {
  name: string;              // lowercase, generic name (no brands)
  portion_grams: number;     // rounded to nearest 5g
  calories_kcal: number;     // rounded to nearest 5kcal
  macros: {
    protein_g: number;       // grams of protein
    carbs_g: number;         // grams of carbohydrates
    fat_g: number;           // grams of fat
  };
  confidence: number;        // 0-1 range (1 = highest confidence)
}
```

### NutritionTotals Schema

```typescript
interface NutritionTotals {
  calories_kcal: number;     // total calories
  macros: {
    protein_g: number;       // total protein
    carbs_g: number;         // total carbohydrates
    fat_g: number;           // total fat
  };
}
```

### Complete Request Example

```json
{
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...",
  "imageType": "base64",
  "hints": "half portion, no dressing",
  "demoMode": false
}
```

### Complete Response Example

```json
{
  "items": [
    {
      "name": "grilled chicken breast",
      "portion_grams": 150,
      "calories_kcal": 165,
      "macros": {
        "protein_g": 31,
        "carbs_g": 0,
        "fat_g": 4
      },
      "confidence": 0.85
    },
    {
      "name": "steamed broccoli",
      "portion_grams": 100,
      "calories_kcal": 35,
      "macros": {
        "protein_g": 3,
        "carbs_g": 7,
        "fat_g": 0
      },
      "confidence": 0.92
    }
  ],
  "total": {
    "calories_kcal": 200,
    "macros": {
      "protein_g": 34,
      "carbs_g": 7,
      "fat_g": 4
    }
  },
  "assumptions": [
    "Estimated medium-sized chicken breast",
    "Broccoli appears steamed without added fats"
  ],
  "notes": "Healthy meal with lean protein and vegetables",
  "processingTime": 2847
}
```

## Error Handling

### HTTP Status Codes

| Code | Status | Description |
|------|--------|-------------|
| 200 | OK | Request successful |
| 400 | Bad Request | Invalid request data |
| 401 | Unauthorized | Authentication required |
| 405 | Method Not Allowed | Only POST requests supported |
| 413 | Request Too Large | Image exceeds 10MB limit |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Server processing error |
| 502 | Bad Gateway | External service unavailable |

### Error Response Format

```json
{
  "error": "Rate limit exceeded",
  "message": "Too many requests. Try again in 45 seconds",
  "statusCode": 429,
  "details": {
    "retryAfter": 45
  }
}
```

### Common Error Scenarios

#### Invalid Image Format (400)
```json
{
  "error": "Invalid image format",
  "message": "Invalid base64 encoding",
  "statusCode": 400
}
```

#### Rate Limit Exceeded (429)
```json
{
  "error": "Rate limit exceeded",
  "message": "Too many requests. Try again in 30 seconds",
  "statusCode": 429
}
```

#### Service Unavailable (502)
```json
{
  "error": "Service unavailable",
  "message": "Analysis service is temporarily unavailable",
  "statusCode": 502
}
```

## Rate Limiting

- **Limit**: 10 requests per minute per IP address
- **Window**: 60 seconds (rolling window)
- **Headers**: `Retry-After` header included in 429 responses
- **Bypass**: Demo mode requests are also rate limited

### Rate Limit Headers

When approaching or exceeding limits:
```
Retry-After: 30
```

## Code Examples

### JavaScript/Node.js

```javascript
const analyzeFood = async (imageData, imageType = 'base64') => {
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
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

    const result = await response.json();
    console.log('Analysis result:', result);
    return result;
  } catch (error) {
    console.error('Analysis failed:', error);
    throw error;
  }
};

// Usage with base64 image
const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...';
analyzeFood(base64Image, 'base64');

// Usage with URL
analyzeFood('https://example.com/food-image.jpg', 'url');
```

### Python

```python
import requests
import json
import base64

def analyze_food(image_path=None, image_url=None, hints=None, demo_mode=False):
    """
    Analyze food image using SnackSnap API
    
    Args:
        image_path: Path to local image file
        image_url: URL to image
        hints: Optional text hints
        demo_mode: Use mock responses
    """
    
    # Prepare request data
    if image_path:
        with open(image_path, 'rb') as f:
            image_data = base64.b64encode(f.read()).decode('utf-8')
            image_data = f"data:image/jpeg;base64,{image_data}"
        
        request_data = {
            'image': image_data,
            'imageType': 'base64'
        }
    elif image_url:
        request_data = {
            'image': image_url,
            'imageType': 'url'
        }
    else:
        raise ValueError("Either image_path or image_url must be provided")
    
    if hints:
        request_data['hints'] = hints
    
    if demo_mode:
        request_data['demoMode'] = True
    
    # Make API request
    try:
        response = requests.post(
            'https://your-app.vercel.app/api/analyze',
            json=request_data,
            headers={'Content-Type': 'application/json'},
            timeout=30
        )
        
        response.raise_for_status()
        return response.json()
        
    except requests.exceptions.RequestException as e:
        print(f"API request failed: {e}")
        if hasattr(e, 'response') and e.response is not None:
            print(f"Error details: {e.response.text}")
        raise

# Usage examples
result = analyze_food(image_path='./food-photo.jpg', hints='large portion')
result = analyze_food(image_url='https://example.com/food.jpg')
result = analyze_food(image_path='./food.jpg', demo_mode=True)
```

### cURL Examples

#### Basic Analysis (Base64)
```bash
curl -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...",
    "imageType": "base64",
    "hints": "medium portion"
  }'
```

#### URL-based Analysis
```bash
curl -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "https://example.com/food-image.jpg",
    "imageType": "url"
  }'
```

#### Demo Mode
```bash
curl -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "any-image-data",
    "imageType": "base64",
    "demoMode": true
  }'
```

#### With Authentication (Demo Mode)
```bash
curl -u demo:snacksnap2024 \
  -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...",
    "imageType": "base64",
    "demoMode": true
  }'
```

### React/Frontend Integration

```jsx
import React, { useState } from 'react';

const FoodAnalyzer = () => {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const analyzeImage = async (file) => {
    setLoading(true);
    setError(null);
    
    try {
      // Convert file to base64
      const base64 = await fileToBase64(file);
      
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: base64,
          imageType: 'base64'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message);
      }

      const analysisResult = await response.json();
      setResult(analysisResult);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
    });
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      analyzeImage(file);
    }
  };

  return (
    <div>
      <input 
        type="file" 
        accept="image/*" 
        onChange={handleFileUpload}
        disabled={loading}
      />
      
      {loading && <p>Analyzing food...</p>}
      {error && <p style={{color: 'red'}}>Error: {error}</p>}
      
      {result && (
        <div>
          <h3>Analysis Results</h3>
          <p>Total Calories: {result.total.calories_kcal} kcal</p>
          <ul>
            {result.items.map((item, index) => (
              <li key={index}>
                {item.name}: {item.portion_grams}g, {item.calories_kcal} kcal
                (Confidence: {Math.round(item.confidence * 100)}%)
              </li>
            ))}
          </ul>
          {result.assumptions.length > 0 && (
            <div>
              <h4>Assumptions:</h4>
              <ul>
                {result.assumptions.map((assumption, index) => (
                  <li key={index}>{assumption}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FoodAnalyzer;
```

## Testing

### Health Check
```bash
curl https://your-app.vercel.app/api/health
```

### Demo Mode Testing
```bash
# Quick demo test
curl -X POST https://your-app.vercel.app/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"image":"test","imageType":"base64","demoMode":true}'
```

### Load Testing
```bash
# Test rate limiting (will trigger 429 after 10 requests)
for i in {1..15}; do
  echo "Request $i:"
  curl -X POST https://your-app.vercel.app/api/analyze \
    -H "Content-Type: application/json" \
    -d '{"image":"test","imageType":"base64","demoMode":true}' \
    -w "Status: %{http_code}\n"
  sleep 1
done
```

### Validation Testing

Test various error conditions:

```bash
# Invalid image type
curl -X POST /api/analyze -d '{"image":"test","imageType":"invalid"}'

# Missing required fields
curl -X POST /api/analyze -d '{"imageType":"base64"}'

# Invalid method
curl -X GET /api/analyze

# Request too large (>10MB)
# Create large payload and test
```

## Troubleshooting

### Common Issues

1. **"OpenAI API key not configured"**
   - Set `OPENAI_API_KEY` environment variable
   - Use demo mode for testing: `"demoMode": true`

2. **"Rate limit exceeded"**
   - Wait for the retry period (shown in error message)
   - Implement exponential backoff in your client

3. **"Invalid image format"**
   - Ensure base64 images include proper data URL prefix
   - Verify image URLs are accessible and valid

4. **"Request too large"**
   - Compress images before sending
   - Maximum size is 10MB

5. **Slow response times**
   - Use demo mode for faster responses (<100ms)
   - Production responses typically take 2-5 seconds

### Debug Mode

Enable detailed logging by setting:
```bash
LOG_LEVEL=debug
HEALTH_CHECK_DETAILED=true
```

### Support

- 📖 [Main Documentation](./README.md)
- 🚀 [Deployment Guide](./DEPLOYMENT.md)
- 🐛 [Issue Tracker](https://github.com/your-username/snacksnap/issues)
- 💬 [Discussions](https://github.com/your-username/snacksnap/discussions)