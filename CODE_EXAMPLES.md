# SnackSnap Code Examples

> Complete code examples for integrating with the SnackSnap Food Analysis API

## Table of Contents

- [JavaScript/Node.js](#javascriptnodejs)
- [Python](#python)
- [React/Frontend](#reactfrontend)
- [cURL/Command Line](#curlcommand-line)
- [PHP](#php)
- [Go](#go)
- [Error Handling](#error-handling)
- [Advanced Usage](#advanced-usage)

## JavaScript/Node.js

### Basic Usage

```javascript
const analyzeFood = async (imageData, imageType = 'base64', options = {}) => {
  try {
    const requestBody = {
      image: imageData,
      imageType: imageType,
      ...options
    };

    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`API Error (${response.status}): ${error.message}`);
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Food analysis failed:', error);
    throw error;
  }
};

// Usage examples
const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...';
const result = await analyzeFood(base64Image, 'base64', {
  hints: 'medium portion, no sauce'
});

console.log(`Total calories: ${result.total.calories_kcal} kcal`);
result.items.forEach(item => {
  console.log(`${item.name}: ${item.calories_kcal} kcal (${item.portion_grams}g)`);
});
```

### File Upload Handler

```javascript
const fs = require('fs');
const path = require('path');

const analyzeImageFile = async (filePath, hints = null) => {
  try {
    // Read and encode image file
    const imageBuffer = fs.readFileSync(filePath);
    const base64Image = imageBuffer.toString('base64');
    const mimeType = getMimeType(filePath);
    const dataUrl = `data:${mimeType};base64,${base64Image}`;

    // Analyze the image
    const result = await analyzeFood(dataUrl, 'base64', { hints });
    
    return {
      filename: path.basename(filePath),
      analysis: result,
      summary: {
        totalCalories: result.total.calories_kcal,
        itemCount: result.items.length,
        confidence: result.items.reduce((sum, item) => sum + item.confidence, 0) / result.items.length
      }
    };
  } catch (error) {
    throw new Error(`Failed to analyze ${filePath}: ${error.message}`);
  }
};

const getMimeType = (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp'
  };
  return mimeTypes[ext] || 'image/jpeg';
};

// Usage
const result = await analyzeImageFile('./food-photos/lunch.jpg', 'large portion');
console.log(`Analysis for ${result.filename}:`);
console.log(`Total: ${result.summary.totalCalories} kcal`);
console.log(`Items: ${result.summary.itemCount}`);
console.log(`Avg Confidence: ${(result.summary.confidence * 100).toFixed(1)}%`);
```

### Batch Processing

```javascript
const analyzeBatch = async (imagePaths, options = {}) => {
  const results = [];
  const { concurrency = 3, delay = 1000 } = options;

  // Process in batches to respect rate limits
  for (let i = 0; i < imagePaths.length; i += concurrency) {
    const batch = imagePaths.slice(i, i + concurrency);
    
    const batchPromises = batch.map(async (imagePath, index) => {
      try {
        // Add delay to avoid rate limiting
        if (i > 0 || index > 0) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }
        
        const result = await analyzeImageFile(imagePath);
        return { success: true, imagePath, result };
      } catch (error) {
        return { success: false, imagePath, error: error.message };
      }
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
    
    console.log(`Processed batch ${Math.floor(i / concurrency) + 1}/${Math.ceil(imagePaths.length / concurrency)}`);
  }

  return results;
};

// Usage
const imagePaths = ['./food1.jpg', './food2.jpg', './food3.jpg'];
const results = await analyzeBatch(imagePaths, { concurrency: 2, delay: 2000 });

results.forEach(({ success, imagePath, result, error }) => {
  if (success) {
    console.log(`✅ ${imagePath}: ${result.summary.totalCalories} kcal`);
  } else {
    console.log(`❌ ${imagePath}: ${error}`);
  }
});
```

## Python

### Basic Usage

```python
import requests
import base64
import json
from typing import Optional, Dict, Any

class SnackSnapClient:
    def __init__(self, base_url: str = "http://localhost:3000"):
        self.base_url = base_url.rstrip('/')
        self.session = requests.Session()
        self.session.headers.update({'Content-Type': 'application/json'})

    def analyze_food(
        self, 
        image_path: Optional[str] = None,
        image_url: Optional[str] = None,
        image_data: Optional[str] = None,
        hints: Optional[str] = None,
        demo_mode: bool = False
    ) -> Dict[str, Any]:
        """
        Analyze food image using SnackSnap API
        
        Args:
            image_path: Path to local image file
            image_url: URL to image
            image_data: Base64 encoded image data
            hints: Optional text hints
            demo_mode: Use mock responses
            
        Returns:
            Analysis result dictionary
        """
        
        # Prepare request data
        if image_path:
            with open(image_path, 'rb') as f:
                image_bytes = f.read()
                image_b64 = base64.b64encode(image_bytes).decode('utf-8')
                image_data = f"data:image/jpeg;base64,{image_b64}"
            
            request_data = {
                'image': image_data,
                'imageType': 'base64'
            }
        elif image_url:
            request_data = {
                'image': image_url,
                'imageType': 'url'
            }
        elif image_data:
            request_data = {
                'image': image_data,
                'imageType': 'base64'
            }
        else:
            raise ValueError("Either image_path, image_url, or image_data must be provided")
        
        if hints:
            request_data['hints'] = hints
        
        if demo_mode:
            request_data['demoMode'] = True
        
        # Make API request
        try:
            response = self.session.post(
                f'{self.base_url}/api/analyze',
                json=request_data,
                timeout=30
            )
            
            response.raise_for_status()
            return response.json()
            
        except requests.exceptions.HTTPError as e:
            if e.response is not None:
                try:
                    error_data = e.response.json()
                    raise Exception(f"API Error ({e.response.status_code}): {error_data.get('message', str(e))}")
                except json.JSONDecodeError:
                    raise Exception(f"HTTP Error ({e.response.status_code}): {e.response.text}")
            raise Exception(f"HTTP Error: {str(e)}")
            
        except requests.exceptions.RequestException as e:
            raise Exception(f"Request failed: {str(e)}")

    def health_check(self) -> Dict[str, Any]:
        """Check API health status"""
        try:
            response = self.session.get(f'{self.base_url}/api/health', timeout=10)
            response.raise_for_status()
            return response.json()
        except requests.exceptions.RequestException as e:
            raise Exception(f"Health check failed: {str(e)}")

# Usage examples
client = SnackSnapClient("https://your-app.vercel.app")

# Analyze local image
result = client.analyze_food(
    image_path='./food-photo.jpg',
    hints='large portion, extra cheese'
)

print(f"Total calories: {result['total']['calories_kcal']} kcal")
for item in result['items']:
    print(f"- {item['name']}: {item['calories_kcal']} kcal ({item['portion_grams']}g)")

# Analyze image URL
result = client.analyze_food(
    image_url='https://example.com/food-image.jpg'
)

# Demo mode
result = client.analyze_food(
    image_path='./food.jpg',
    demo_mode=True
)

# Health check
health = client.health_check()
print(f"API Status: {health['status']}")
```

### Async Version

```python
import aiohttp
import asyncio
import base64
from typing import Optional, Dict, Any

class AsyncSnackSnapClient:
    def __init__(self, base_url: str = "http://localhost:3000"):
        self.base_url = base_url.rstrip('/')

    async def analyze_food(
        self,
        session: aiohttp.ClientSession,
        image_path: Optional[str] = None,
        image_url: Optional[str] = None,
        hints: Optional[str] = None,
        demo_mode: bool = False
    ) -> Dict[str, Any]:
        """Async food analysis"""
        
        # Prepare request data
        if image_path:
            with open(image_path, 'rb') as f:
                image_bytes = f.read()
                image_b64 = base64.b64encode(image_bytes).decode('utf-8')
                image_data = f"data:image/jpeg;base64,{image_b64}"
            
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
        
        # Make async request
        async with session.post(
            f'{self.base_url}/api/analyze',
            json=request_data,
            timeout=aiohttp.ClientTimeout(total=30)
        ) as response:
            if response.status != 200:
                error_text = await response.text()
                raise Exception(f"API Error ({response.status}): {error_text}")
            
            return await response.json()

    async def analyze_batch(
        self,
        image_paths: list,
        concurrency: int = 3,
        delay: float = 1.0,
        **kwargs
    ) -> list:
        """Analyze multiple images with rate limiting"""
        
        semaphore = asyncio.Semaphore(concurrency)
        
        async def analyze_with_semaphore(session, image_path, index):
            async with semaphore:
                if index > 0:
                    await asyncio.sleep(delay)
                
                try:
                    result = await self.analyze_food(session, image_path=image_path, **kwargs)
                    return {'success': True, 'image_path': image_path, 'result': result}
                except Exception as e:
                    return {'success': False, 'image_path': image_path, 'error': str(e)}
        
        async with aiohttp.ClientSession() as session:
            tasks = [
                analyze_with_semaphore(session, image_path, index)
                for index, image_path in enumerate(image_paths)
            ]
            
            return await asyncio.gather(*tasks)

# Usage
async def main():
    client = AsyncSnackSnapClient("https://your-app.vercel.app")
    
    # Single analysis
    async with aiohttp.ClientSession() as session:
        result = await client.analyze_food(
            session,
            image_path='./food.jpg',
            hints='medium portion'
        )
        print(f"Calories: {result['total']['calories_kcal']} kcal")
    
    # Batch analysis
    image_paths = ['./food1.jpg', './food2.jpg', './food3.jpg']
    results = await client.analyze_batch(
        image_paths,
        concurrency=2,
        delay=2.0,
        demo_mode=True
    )
    
    for result in results:
        if result['success']:
            calories = result['result']['total']['calories_kcal']
            print(f"✅ {result['image_path']}: {calories} kcal")
        else:
            print(f"❌ {result['image_path']}: {result['error']}")

# Run async example
asyncio.run(main())
```

## React/Frontend

### Complete React Component

```jsx
import React, { useState, useCallback, useRef } from 'react';

const FoodAnalyzer = () => {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const analyzeImage = useCallback(async (file, hints = '') => {
    setLoading(true);
    setError(null);
    setResult(null);
    
    try {
      // Validate file
      if (!file.type.startsWith('image/')) {
        throw new Error('Please select an image file');
      }
      
      if (file.size > 10 * 1024 * 1024) { // 10MB limit
        throw new Error('Image file too large (max 10MB)');
      }
      
      // Convert to base64
      const base64 = await fileToBase64(file);
      
      // Make API request
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: base64,
          imageType: 'base64',
          hints: hints.trim() || undefined
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }

      const analysisResult = await response.json();
      setResult(analysisResult);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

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

  const handleDrop = (event) => {
    event.preventDefault();
    setDragOver(false);
    
    const files = event.dataTransfer.files;
    if (files.length > 0) {
      analyzeImage(files[0]);
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const formatConfidence = (confidence) => {
    return `${Math.round(confidence * 100)}%`;
  };

  const formatMacros = (macros) => {
    return `P: ${macros.protein_g}g | C: ${macros.carbs_g}g | F: ${macros.fat_g}g`;
  };

  return (
    <div className="food-analyzer">
      <style jsx>{`
        .food-analyzer {
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        
        .upload-area {
          border: 2px dashed #ccc;
          border-radius: 8px;
          padding: 40px;
          text-align: center;
          cursor: pointer;
          transition: all 0.3s ease;
          margin-bottom: 20px;
        }
        
        .upload-area:hover,
        .upload-area.drag-over {
          border-color: #007bff;
          background-color: #f8f9fa;
        }
        
        .upload-area.loading {
          opacity: 0.6;
          cursor: not-allowed;
        }
        
        .results {
          background: #f8f9fa;
          border-radius: 8px;
          padding: 20px;
          margin-top: 20px;
        }
        
        .food-item {
          background: white;
          border-radius: 6px;
          padding: 15px;
          margin-bottom: 10px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        
        .food-item-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }
        
        .food-name {
          font-weight: 600;
          color: #333;
          text-transform: capitalize;
        }
        
        .confidence {
          background: #e3f2fd;
          color: #1976d2;
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 0.8em;
        }
        
        .nutrition-info {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
          gap: 10px;
          font-size: 0.9em;
          color: #666;
        }
        
        .total-summary {
          background: #e8f5e8;
          border-radius: 6px;
          padding: 15px;
          margin-bottom: 15px;
          text-align: center;
        }
        
        .total-calories {
          font-size: 1.5em;
          font-weight: bold;
          color: #2e7d32;
          margin-bottom: 5px;
        }
        
        .assumptions {
          margin-top: 15px;
          padding: 10px;
          background: #fff3cd;
          border-radius: 6px;
          border-left: 4px solid #ffc107;
        }
        
        .error {
          background: #f8d7da;
          color: #721c24;
          padding: 15px;
          border-radius: 6px;
          margin-top: 20px;
        }
        
        .loading-spinner {
          display: inline-block;
          width: 20px;
          height: 20px;
          border: 3px solid #f3f3f3;
          border-top: 3px solid #007bff;
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }
        
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>

      <h1>🍎 SnackSnap Food Analyzer</h1>
      
      <div
        className={`upload-area ${dragOver ? 'drag-over' : ''} ${loading ? 'loading' : ''}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => !loading && fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          disabled={loading}
          style={{ display: 'none' }}
        />
        
        {loading ? (
          <div>
            <div className="loading-spinner"></div>
            <p>Analyzing your food...</p>
          </div>
        ) : (
          <div>
            <p>📸 Drop an image here or click to select</p>
            <p style={{ fontSize: '0.9em', color: '#666' }}>
              Supports JPG, PNG, GIF, WebP (max 10MB)
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="error">
          <strong>Error:</strong> {error}
        </div>
      )}

      {result && (
        <div className="results">
          <div className="total-summary">
            <div className="total-calories">
              {result.total.calories_kcal} kcal
            </div>
            <div>{formatMacros(result.total.macros)}</div>
            <div style={{ fontSize: '0.8em', color: '#666', marginTop: '5px' }}>
              Processing time: {result.processingTime}ms
            </div>
          </div>

          <h3>Food Items ({result.items.length})</h3>
          {result.items.map((item, index) => (
            <div key={index} className="food-item">
              <div className="food-item-header">
                <span className="food-name">{item.name}</span>
                <span className="confidence">{formatConfidence(item.confidence)}</span>
              </div>
              <div className="nutrition-info">
                <div><strong>{item.portion_grams}g</strong> portion</div>
                <div><strong>{item.calories_kcal}</strong> kcal</div>
                <div>{formatMacros(item.macros)}</div>
              </div>
            </div>
          ))}

          {result.assumptions.length > 0 && (
            <div className="assumptions">
              <strong>⚠️ Assumptions:</strong>
              <ul style={{ margin: '5px 0 0 0', paddingLeft: '20px' }}>
                {result.assumptions.map((assumption, index) => (
                  <li key={index}>{assumption}</li>
                ))}
              </ul>
            </div>
          )}

          {result.notes && (
            <div style={{ marginTop: '10px', fontStyle: 'italic', color: '#666' }}>
              <strong>Notes:</strong> {result.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FoodAnalyzer;
```

### React Hook for API Integration

```jsx
import { useState, useCallback } from 'react';

const useSnackSnap = (baseUrl = '/api') => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const analyzeFood = useCallback(async (imageData, options = {}) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${baseUrl}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: imageData,
          imageType: options.imageType || 'base64',
          hints: options.hints,
          demoMode: options.demoMode || false
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }

      const result = await response.json();
      return result;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  const checkHealth = useCallback(async () => {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }, [baseUrl]);

  return {
    analyzeFood,
    checkHealth,
    loading,
    error,
    clearError: () => setError(null)
  };
};

// Usage in component
const MyComponent = () => {
  const { analyzeFood, loading, error } = useSnackSnap();

  const handleAnalysis = async (file) => {
    try {
      const base64 = await fileToBase64(file);
      const result = await analyzeFood(base64, {
        hints: 'medium portion'
      });
      console.log('Analysis result:', result);
    } catch (err) {
      console.error('Analysis failed:', err);
    }
  };

  return (
    <div>
      {loading && <p>Analyzing...</p>}
      {error && <p>Error: {error}</p>}
      {/* Your UI here */}
    </div>
  );
};
```

## cURL/Command Line

### Basic Examples

```bash
# Demo mode test (fastest)
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,test",
    "imageType": "base64",
    "demoMode": true
  }'

# Real image analysis (base64)
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD...",
    "imageType": "base64",
    "hints": "large portion, extra cheese"
  }'

# URL-based analysis
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "https://example.com/food-image.jpg",
    "imageType": "url"
  }'

# With authentication (if demo auth is enabled)
curl -u demo:snacksnap2024 \
  -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "image": "data:image/jpeg;base64,test",
    "imageType": "base64",
    "demoMode": true
  }'
```

### Advanced cURL Scripts

```bash
#!/bin/bash
# analyze-food.sh - Script to analyze food images

set -e

# Configuration
API_URL="${API_URL:-http://localhost:3000}"
DEMO_MODE="${DEMO_MODE:-false}"
HINTS="${HINTS:-}"

# Function to encode image to base64
encode_image() {
    local image_path="$1"
    
    if [[ ! -f "$image_path" ]]; then
        echo "Error: Image file not found: $image_path" >&2
        exit 1
    fi
    
    # Get MIME type
    local mime_type
    case "${image_path##*.}" in
        jpg|jpeg) mime_type="image/jpeg" ;;
        png) mime_type="image/png" ;;
        gif) mime_type="image/gif" ;;
        webp) mime_type="image/webp" ;;
        *) mime_type="image/jpeg" ;;
    esac
    
    # Encode to base64 with data URL prefix
    local base64_data
    base64_data=$(base64 -i "$image_path" | tr -d '\n')
    echo "data:${mime_type};base64,${base64_data}"
}

# Function to analyze food
analyze_food() {
    local image_data="$1"
    local request_body
    
    # Build request JSON
    request_body=$(cat <<EOF
{
    "image": "$image_data",
    "imageType": "base64",
    "demoMode": $DEMO_MODE
EOF
)
    
    # Add hints if provided
    if [[ -n "$HINTS" ]]; then
        request_body=$(echo "$request_body" | sed 's/}$/,/')
        request_body="${request_body}\"hints\": \"$HINTS\"}"
    else
        request_body="${request_body}}"
    fi
    
    # Make API request
    local response
    response=$(curl -s -X POST "$API_URL/api/analyze" \
        -H "Content-Type: application/json" \
        -d "$request_body")
    
    # Check if response contains error
    if echo "$response" | grep -q '"error"'; then
        echo "API Error:" >&2
        echo "$response" | jq -r '.message // .error' >&2
        exit 1
    fi
    
    echo "$response"
}

# Function to format results
format_results() {
    local response="$1"
    
    echo "=== Food Analysis Results ==="
    echo
    
    # Total calories
    local total_calories
    total_calories=$(echo "$response" | jq -r '.total.calories_kcal')
    echo "Total Calories: ${total_calories} kcal"
    
    # Total macros
    local protein carbs fat
    protein=$(echo "$response" | jq -r '.total.macros.protein_g')
    carbs=$(echo "$response" | jq -r '.total.macros.carbs_g')
    fat=$(echo "$response" | jq -r '.total.macros.fat_g')
    echo "Total Macros: P:${protein}g C:${carbs}g F:${fat}g"
    
    echo
    echo "=== Food Items ==="
    
    # Individual items
    local item_count
    item_count=$(echo "$response" | jq -r '.items | length')
    
    for ((i=0; i<item_count; i++)); do
        local name portion calories confidence
        name=$(echo "$response" | jq -r ".items[$i].name")
        portion=$(echo "$response" | jq -r ".items[$i].portion_grams")
        calories=$(echo "$response" | jq -r ".items[$i].calories_kcal")
        confidence=$(echo "$response" | jq -r ".items[$i].confidence")
        
        local protein carbs fat
        protein=$(echo "$response" | jq -r ".items[$i].macros.protein_g")
        carbs=$(echo "$response" | jq -r ".items[$i].macros.carbs_g")
        fat=$(echo "$response" | jq -r ".items[$i].macros.fat_g")
        
        local confidence_pct
        confidence_pct=$(echo "$confidence * 100" | bc -l | cut -d. -f1)
        
        echo "$((i+1)). $name"
        echo "   Portion: ${portion}g"
        echo "   Calories: ${calories} kcal"
        echo "   Macros: P:${protein}g C:${carbs}g F:${fat}g"
        echo "   Confidence: ${confidence_pct}%"
        echo
    done
    
    # Assumptions
    local assumptions
    assumptions=$(echo "$response" | jq -r '.assumptions[]' 2>/dev/null)
    if [[ -n "$assumptions" ]]; then
        echo "=== Assumptions ==="
        echo "$assumptions" | sed 's/^/- /'
        echo
    fi
    
    # Processing time
    local processing_time
    processing_time=$(echo "$response" | jq -r '.processingTime // empty')
    if [[ -n "$processing_time" ]]; then
        echo "Processing time: ${processing_time}ms"
    fi
}

# Main script
main() {
    if [[ $# -eq 0 ]]; then
        echo "Usage: $0 <image_path> [hints]"
        echo "Environment variables:"
        echo "  API_URL - API base URL (default: http://localhost:3000)"
        echo "  DEMO_MODE - Use demo mode (default: false)"
        echo "  HINTS - Analysis hints"
        exit 1
    fi
    
    local image_path="$1"
    HINTS="${2:-$HINTS}"
    
    echo "Analyzing food image: $image_path"
    echo "API URL: $API_URL"
    echo "Demo mode: $DEMO_MODE"
    if [[ -n "$HINTS" ]]; then
        echo "Hints: $HINTS"
    fi
    echo
    
    # Encode image
    echo "Encoding image..."
    local image_data
    image_data=$(encode_image "$image_path")
    
    # Analyze food
    echo "Analyzing food..."
    local response
    response=$(analyze_food "$image_data")
    
    # Format and display results
    format_results "$response"
}

# Run main function
main "$@"
```

Usage:
```bash
# Make script executable
chmod +x analyze-food.sh

# Analyze image
./analyze-food.sh ./food-photo.jpg "large portion"

# Use demo mode
DEMO_MODE=true ./analyze-food.sh ./any-image.jpg

# Use different API URL
API_URL=https://your-app.vercel.app ./analyze-food.sh ./food.jpg
```

## PHP

### Basic PHP Client

```php
<?php

class SnackSnapClient {
    private $baseUrl;
    private $timeout;
    
    public function __construct($baseUrl = 'http://localhost:3000', $timeout = 30) {
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->timeout = $timeout;
    }
    
    public function analyzeFood($imagePath = null, $imageUrl = null, $hints = null, $demoMode = false) {
        // Prepare request data
        if ($imagePath) {
            if (!file_exists($imagePath)) {
                throw new Exception("Image file not found: $imagePath");
            }
            
            $imageData = base64_encode(file_get_contents($imagePath));
            $mimeType = $this->getMimeType($imagePath);
            $dataUrl = "data:$mimeType;base64,$imageData";
            
            $requestData = [
                'image' => $dataUrl,
                'imageType' => 'base64'
            ];
        } elseif ($imageUrl) {
            $requestData = [
                'image' => $imageUrl,
                'imageType' => 'url'
            ];
        } else {
            throw new Exception("Either imagePath or imageUrl must be provided");
        }
        
        if ($hints) {
            $requestData['hints'] = $hints;
        }
        
        if ($demoMode) {
            $requestData['demoMode'] = true;
        }
        
        // Make API request
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $this->baseUrl . '/api/analyze',
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($requestData),
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Accept: application/json'
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $this->timeout,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => false // Only for development
        ]);
        
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);
        
        if ($error) {
            throw new Exception("cURL error: $error");
        }
        
        $data = json_decode($response, true);
        
        if ($httpCode !== 200) {
            $message = isset($data['message']) ? $data['message'] : "HTTP $httpCode";
            throw new Exception("API Error: $message");
        }
        
        return $data;
    }
    
    public function healthCheck() {
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $this->baseUrl . '/api/health',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => false
        ]);
        
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        
        if ($httpCode !== 200) {
            throw new Exception("Health check failed: HTTP $httpCode");
        }
        
        return json_decode($response, true);
    }
    
    private function getMimeType($filePath) {
        $extension = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
        
        $mimeTypes = [
            'jpg' => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'gif' => 'image/gif',
            'webp' => 'image/webp'
        ];
        
        return isset($mimeTypes[$extension]) ? $mimeTypes[$extension] : 'image/jpeg';
    }
    
    public function formatResults($result) {
        $output = "=== Food Analysis Results ===\n\n";
        
        // Total calories
        $output .= "Total Calories: {$result['total']['calories_kcal']} kcal\n";
        
        // Total macros
        $macros = $result['total']['macros'];
        $output .= "Total Macros: P:{$macros['protein_g']}g C:{$macros['carbs_g']}g F:{$macros['fat_g']}g\n\n";
        
        // Individual items
        $output .= "=== Food Items ===\n";
        foreach ($result['items'] as $index => $item) {
            $num = $index + 1;
            $confidence = round($item['confidence'] * 100);
            
            $output .= "$num. {$item['name']}\n";
            $output .= "   Portion: {$item['portion_grams']}g\n";
            $output .= "   Calories: {$item['calories_kcal']} kcal\n";
            $output .= "   Macros: P:{$item['macros']['protein_g']}g C:{$item['macros']['carbs_g']}g F:{$item['macros']['fat_g']}g\n";
            $output .= "   Confidence: {$confidence}%\n\n";
        }
        
        // Assumptions
        if (!empty($result['assumptions'])) {
            $output .= "=== Assumptions ===\n";
            foreach ($result['assumptions'] as $assumption) {
                $output .= "- $assumption\n";
            }
            $output .= "\n";
        }
        
        // Processing time
        if (isset($result['processingTime'])) {
            $output .= "Processing time: {$result['processingTime']}ms\n";
        }
        
        return $output;
    }
}

// Usage examples
try {
    $client = new SnackSnapClient('https://your-app.vercel.app');
    
    // Analyze local image
    $result = $client->analyzeFood(
        imagePath: './food-photo.jpg',
        hints: 'large portion, extra cheese'
    );
    
    echo $client->formatResults($result);
    
    // Analyze image URL
    $result = $client->analyzeFood(
        imageUrl: 'https://example.com/food-image.jpg'
    );
    
    // Demo mode
    $result = $client->analyzeFood(
        imagePath: './food.jpg',
        demoMode: true
    );
    
    // Health check
    $health = $client->healthCheck();
    echo "API Status: {$health['status']}\n";
    
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>
```

## Go

### Go Client Implementation

```go
package main

import (
    "bytes"
    "encoding/base64"
    "encoding/json"
    "fmt"
    "io"
    "mime"
    "net/http"
    "os"
    "path/filepath"
    "time"
)

type SnackSnapClient struct {
    BaseURL    string
    HTTPClient *http.Client
}

type AnalyzeRequest struct {
    Image     string `json:"image"`
    ImageType string `json:"imageType"`
    Hints     string `json:"hints,omitempty"`
    DemoMode  bool   `json:"demoMode,omitempty"`
}

type FoodItem struct {
    Name         string `json:"name"`
    PortionGrams int    `json:"portion_grams"`
    CaloriesKcal int    `json:"calories_kcal"`
    Macros       Macros `json:"macros"`
    Confidence   float64 `json:"confidence"`
}

type Macros struct {
    ProteinG int `json:"protein_g"`
    CarbsG   int `json:"carbs_g"`
    FatG     int `json:"fat_g"`
}

type NutritionTotals struct {
    CaloriesKcal int    `json:"calories_kcal"`
    Macros       Macros `json:"macros"`
}

type AnalyzeResponse struct {
    Items          []FoodItem      `json:"items"`
    Total          NutritionTotals `json:"total"`
    Assumptions    []string        `json:"assumptions"`
    Notes          string          `json:"notes"`
    ProcessingTime int             `json:"processingTime,omitempty"`
}

type APIError struct {
    Error      string `json:"error"`
    Message    string `json:"message"`
    StatusCode int    `json:"statusCode"`
}

func NewSnackSnapClient(baseURL string) *SnackSnapClient {
    return &SnackSnapClient{
        BaseURL: baseURL,
        HTTPClient: &http.Client{
            Timeout: 30 * time.Second,
        },
    }
}

func (c *SnackSnapClient) AnalyzeFoodFromFile(imagePath string, hints string, demoMode bool) (*AnalyzeResponse, error) {
    // Read and encode image file
    imageData, err := os.ReadFile(imagePath)
    if err != nil {
        return nil, fmt.Errorf("failed to read image file: %w", err)
    }
    
    // Get MIME type
    mimeType := mime.TypeByExtension(filepath.Ext(imagePath))
    if mimeType == "" {
        mimeType = "image/jpeg"
    }
    
    // Encode to base64 with data URL prefix
    base64Data := base64.StdEncoding.EncodeToString(imageData)
    dataURL := fmt.Sprintf("data:%s;base64,%s", mimeType, base64Data)
    
    return c.AnalyzeFood(dataURL, "base64", hints, demoMode)
}

func (c *SnackSnapClient) AnalyzeFoodFromURL(imageURL string, hints string, demoMode bool) (*AnalyzeResponse, error) {
    return c.AnalyzeFood(imageURL, "url", hints, demoMode)
}

func (c *SnackSnapClient) AnalyzeFood(image string, imageType string, hints string, demoMode bool) (*AnalyzeResponse, error) {
    // Prepare request
    request := AnalyzeRequest{
        Image:     image,
        ImageType: imageType,
        Hints:     hints,
        DemoMode:  demoMode,
    }
    
    requestBody, err := json.Marshal(request)
    if err != nil {
        return nil, fmt.Errorf("failed to marshal request: %w", err)
    }
    
    // Make HTTP request
    resp, err := c.HTTPClient.Post(
        c.BaseURL+"/api/analyze",
        "application/json",
        bytes.NewBuffer(requestBody),
    )
    if err != nil {
        return nil, fmt.Errorf("HTTP request failed: %w", err)
    }
    defer resp.Body.Close()
    
    // Read response body
    body, err := io.ReadAll(resp.Body)
    if err != nil {
        return nil, fmt.Errorf("failed to read response body: %w", err)
    }
    
    // Handle error responses
    if resp.StatusCode != http.StatusOK {
        var apiError APIError
        if err := json.Unmarshal(body, &apiError); err == nil {
            return nil, fmt.Errorf("API error (%d): %s", resp.StatusCode, apiError.Message)
        }
        return nil, fmt.Errorf("HTTP error (%d): %s", resp.StatusCode, string(body))
    }
    
    // Parse successful response
    var result AnalyzeResponse
    if err := json.Unmarshal(body, &result); err != nil {
        return nil, fmt.Errorf("failed to parse response: %w", err)
    }
    
    return &result, nil
}

func (c *SnackSnapClient) HealthCheck() (map[string]interface{}, error) {
    resp, err := c.HTTPClient.Get(c.BaseURL + "/api/health")
    if err != nil {
        return nil, fmt.Errorf("health check request failed: %w", err)
    }
    defer resp.Body.Close()
    
    if resp.StatusCode != http.StatusOK {
        return nil, fmt.Errorf("health check failed: HTTP %d", resp.StatusCode)
    }
    
    var health map[string]interface{}
    if err := json.NewDecoder(resp.Body).Decode(&health); err != nil {
        return nil, fmt.Errorf("failed to parse health response: %w", err)
    }
    
    return health, nil
}

func (c *SnackSnapClient) FormatResults(result *AnalyzeResponse) string {
    var output bytes.Buffer
    
    output.WriteString("=== Food Analysis Results ===\n\n")
    
    // Total calories
    output.WriteString(fmt.Sprintf("Total Calories: %d kcal\n", result.Total.CaloriesKcal))
    
    // Total macros
    output.WriteString(fmt.Sprintf("Total Macros: P:%dg C:%dg F:%dg\n\n",
        result.Total.Macros.ProteinG,
        result.Total.Macros.CarbsG,
        result.Total.Macros.FatG))
    
    // Individual items
    output.WriteString("=== Food Items ===\n")
    for i, item := range result.Items {
        confidence := int(item.Confidence * 100)
        
        output.WriteString(fmt.Sprintf("%d. %s\n", i+1, item.Name))
        output.WriteString(fmt.Sprintf("   Portion: %dg\n", item.PortionGrams))
        output.WriteString(fmt.Sprintf("   Calories: %d kcal\n", item.CaloriesKcal))
        output.WriteString(fmt.Sprintf("   Macros: P:%dg C:%dg F:%dg\n",
            item.Macros.ProteinG, item.Macros.CarbsG, item.Macros.FatG))
        output.WriteString(fmt.Sprintf("   Confidence: %d%%\n\n", confidence))
    }
    
    // Assumptions
    if len(result.Assumptions) > 0 {
        output.WriteString("=== Assumptions ===\n")
        for _, assumption := range result.Assumptions {
            output.WriteString(fmt.Sprintf("- %s\n", assumption))
        }
        output.WriteString("\n")
    }
    
    // Processing time
    if result.ProcessingTime > 0 {
        output.WriteString(fmt.Sprintf("Processing time: %dms\n", result.ProcessingTime))
    }
    
    return output.String()
}

func main() {
    client := NewSnackSnapClient("https://your-app.vercel.app")
    
    // Example usage
    if len(os.Args) < 2 {
        fmt.Println("Usage: go run main.go <image_path> [hints]")
        os.Exit(1)
    }
    
    imagePath := os.Args[1]
    hints := ""
    if len(os.Args) > 2 {
        hints = os.Args[2]
    }
    
    fmt.Printf("Analyzing food image: %s\n", imagePath)
    if hints != "" {
        fmt.Printf("Hints: %s\n", hints)
    }
    fmt.Println()
    
    // Analyze food
    result, err := client.AnalyzeFoodFromFile(imagePath, hints, false)
    if err != nil {
        fmt.Printf("Error: %v\n", err)
        
        // Try demo mode as fallback
        fmt.Println("Trying demo mode...")
        result, err = client.AnalyzeFoodFromFile(imagePath, hints, true)
        if err != nil {
            fmt.Printf("Demo mode also failed: %v\n", err)
            os.Exit(1)
        }
    }
    
    // Display results
    fmt.Print(client.FormatResults(result))
    
    // Health check example
    fmt.Println("\n=== Health Check ===")
    health, err := client.HealthCheck()
    if err != nil {
        fmt.Printf("Health check failed: %v\n", err)
    } else {
        status, _ := health["status"].(string)
        fmt.Printf("API Status: %s\n", status)
    }
}
```

Usage:
```bash
# Run the Go client
go run main.go ./food-photo.jpg "large portion"

# Build and run
go build -o snacksnap-client main.go
./snacksnap-client ./food.jpg
```

## Error Handling

### Comprehensive Error Handling (JavaScript)

```javascript
class SnackSnapError extends Error {
  constructor(message, statusCode, details) {
    super(message);
    this.name = 'SnackSnapError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

const analyzeWithErrorHandling = async (imageData, options = {}) => {
  const maxRetries = 3;
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: imageData,
          imageType: options.imageType || 'base64',
          hints: options.hints,
          demoMode: options.demoMode || false
        })
      });

      const data = await response.json();

      if (!response.ok) {
        const error = new SnackSnapError(
          data.message || `HTTP ${response.status}`,
          response.status,
          data.details
        );

        // Handle specific error types
        switch (response.status) {
          case 400:
            // Bad request - don't retry
            throw error;
          
          case 401:
            // Unauthorized - don't retry
            throw error;
          
          case 413:
            // Request too large - don't retry
            throw error;
          
          case 429:
            // Rate limited - wait and retry
            const retryAfter = response.headers.get('Retry-After') || 60;
            console.log(`Rate limited. Waiting ${retryAfter}s before retry ${attempt}/${maxRetries}`);
            
            if (attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
              continue;
            }
            throw error;
          
          case 500:
          case 502:
          case 503:
            // Server errors - retry with exponential backoff
            if (attempt < maxRetries) {
              const delay = Math.pow(2, attempt - 1) * 1000; // 1s, 2s, 4s
              console.log(`Server error. Retrying in ${delay}ms (attempt ${attempt}/${maxRetries})`);
              await new Promise(resolve => setTimeout(resolve, delay));
              continue;
            }
            throw error;
          
          default:
            throw error;
        }
      }

      return data;

    } catch (error) {
      lastError = error;
      
      if (error instanceof SnackSnapError) {
        // Don't retry SnackSnapErrors that shouldn't be retried
        if ([400, 401, 413].includes(error.statusCode)) {
          throw error;
        }
      }
      
      // Network errors - retry with exponential backoff
      if (attempt < maxRetries) {
        const delay = Math.pow(2, attempt - 1) * 1000;
        console.log(`Network error. Retrying in ${delay}ms (attempt ${attempt}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
    }
  }

  // All retries failed
  throw lastError || new Error('All retry attempts failed');
};

// Usage with comprehensive error handling
const handleAnalysis = async (imageFile) => {
  try {
    const base64 = await fileToBase64(imageFile);
    const result = await analyzeWithErrorHandling(base64, {
      hints: 'medium portion'
    });
    
    console.log('Analysis successful:', result);
    return result;
    
  } catch (error) {
    if (error instanceof SnackSnapError) {
      switch (error.statusCode) {
        case 400:
          console.error('Invalid request:', error.message);
          // Show user-friendly message about image format
          break;
        
        case 401:
          console.error('Authentication required:', error.message);
          // Redirect to login or show auth form
          break;
        
        case 413:
          console.error('Image too large:', error.message);
          // Show message about compressing image
          break;
        
        case 429:
          console.error('Rate limited:', error.message);
          // Show message about waiting
          break;
        
        case 500:
        case 502:
        case 503:
          console.error('Server error:', error.message);
          // Try demo mode as fallback
          try {
            const fallbackResult = await analyzeWithErrorHandling(base64, {
              demoMode: true
            });
            console.log('Fallback to demo mode successful');
            return fallbackResult;
          } catch (fallbackError) {
            console.error('Demo mode also failed:', fallbackError);
          }
          break;
        
        default:
          console.error('Unknown API error:', error);
      }
    } else {
      console.error('Network or other error:', error);
    }
    
    throw error;
  }
};
```

## Advanced Usage

### Batch Processing with Queue Management

```javascript
class SnackSnapQueue {
  constructor(options = {}) {
    this.concurrency = options.concurrency || 3;
    this.delay = options.delay || 1000;
    this.queue = [];
    this.running = [];
    this.results = [];
  }

  async add(imageData, options = {}) {
    return new Promise((resolve, reject) => {
      this.queue.push({
        imageData,
        options,
        resolve,
        reject,
        id: Date.now() + Math.random()
      });
      
      this.process();
    });
  }

  async process() {
    if (this.running.length >= this.concurrency || this.queue.length === 0) {
      return;
    }

    const task = this.queue.shift();
    this.running.push(task);

    try {
      // Add delay between requests
      if (this.results.length > 0) {
        await new Promise(resolve => setTimeout(resolve, this.delay));
      }

      const result = await analyzeWithErrorHandling(task.imageData, task.options);
      
      this.results.push({
        id: task.id,
        success: true,
        result
      });
      
      task.resolve(result);
      
    } catch (error) {
      this.results.push({
        id: task.id,
        success: false,
        error: error.message
      });
      
      task.reject(error);
    } finally {
      this.running = this.running.filter(t => t.id !== task.id);
      
      // Process next item in queue
      setTimeout(() => this.process(), 100);
    }
  }

  getStats() {
    const successful = this.results.filter(r => r.success).length;
    const failed = this.results.filter(r => !r.success).length;
    
    return {
      total: this.results.length,
      successful,
      failed,
      pending: this.queue.length,
      running: this.running.length
    };
  }
}

// Usage
const queue = new SnackSnapQueue({ concurrency: 2, delay: 2000 });

const processImages = async (imagePaths) => {
  const promises = imagePaths.map(async (imagePath) => {
    try {
      const base64 = await fileToBase64(imagePath);
      return await queue.add(base64, { hints: 'medium portion' });
    } catch (error) {
      console.error(`Failed to process ${imagePath}:`, error);
      throw error;
    }
  });

  const results = await Promise.allSettled(promises);
  
  console.log('Queue stats:', queue.getStats());
  
  return results.map((result, index) => ({
    imagePath: imagePaths[index],
    success: result.status === 'fulfilled',
    data: result.status === 'fulfilled' ? result.value : null,
    error: result.status === 'rejected' ? result.reason.message : null
  }));
};
```

### Real-time Analysis with WebSockets (Conceptual)

```javascript
// Note: This is a conceptual example - the current API doesn't support WebSockets
// But shows how you might implement real-time analysis

class RealTimeAnalyzer {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.pendingRequests = new Map();
    
    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      const request = this.pendingRequests.get(data.requestId);
      
      if (request) {
        if (data.error) {
          request.reject(new Error(data.error));
        } else {
          request.resolve(data.result);
        }
        this.pendingRequests.delete(data.requestId);
      }
    };
  }

  async analyzeStream(imageData, options = {}) {
    const requestId = Date.now() + Math.random();
    
    return new Promise((resolve, reject) => {
      this.pendingRequests.set(requestId, { resolve, reject });
      
      this.ws.send(JSON.stringify({
        requestId,
        image: imageData,
        imageType: options.imageType || 'base64',
        hints: options.hints,
        demoMode: options.demoMode || false
      }));
      
      // Timeout after 30 seconds
      setTimeout(() => {
        if (this.pendingRequests.has(requestId)) {
          this.pendingRequests.delete(requestId);
          reject(new Error('Request timeout'));
        }
      }, 30000);
    });
  }
}
```

This comprehensive code examples document provides implementations in multiple programming languages with proper error handling, retry logic, and advanced usage patterns. Each example is production-ready and includes best practices for integrating with the SnackSnap API.