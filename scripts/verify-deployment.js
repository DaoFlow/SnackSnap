#!/usr/bin/env node

/**
 * Deployment Verification Script for SnackSnap
 * 
 * This script verifies that a deployment is working correctly by:
 * 1. Checking the health endpoint
 * 2. Testing demo mode functionality
 * 3. Validating environment configuration
 * 4. Testing API endpoints
 */

const https = require('https');
const http = require('http');

class DeploymentVerifier {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
    this.results = [];
  }

  log(message, type = 'info') {
    const timestamp = new Date().toISOString();
    const prefix = type === 'error' ? '❌' : type === 'success' ? '✅' : 'ℹ️';
    console.log(`${prefix} [${timestamp}] ${message}`);
  }

  async makeRequest(path, options = {}) {
    return new Promise((resolve, reject) => {
      const url = `${this.baseUrl}${path}`;
      const isHttps = url.startsWith('https://');
      const client = isHttps ? https : http;
      
      const requestOptions = {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        },
        timeout: 30000
      };

      const req = client.request(url, requestOptions, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const jsonData = data ? JSON.parse(data) : {};
            resolve({
              statusCode: res.statusCode,
              headers: res.headers,
              data: jsonData
            });
          } catch (e) {
            resolve({
              statusCode: res.statusCode,
              headers: res.headers,
              data: data
            });
          }
        });
      });

      req.on('error', reject);
      req.on('timeout', () => reject(new Error('Request timeout')));

      if (options.body) {
        req.write(JSON.stringify(options.body));
      }

      req.end();
    });
  }

  async testHealthEndpoint() {
    this.log('Testing health endpoint...');
    
    try {
      const response = await this.makeRequest('/api/health');
      
      if (response.statusCode === 200) {
        this.log('Health endpoint responding correctly', 'success');
        
        if (response.data.status) {
          this.log(`System status: ${response.data.status}`, 
            response.data.status === 'healthy' ? 'success' : 'info');
          
          if (response.data.services) {
            this.log(`OpenAI service: ${response.data.services.openai?.status || 'unknown'}`);
            this.log(`Demo service: ${response.data.services.demo?.status || 'unknown'}`);
          }
        }
        
        return true;
      } else {
        this.log(`Health endpoint returned status ${response.statusCode}`, 'error');
        return false;
      }
    } catch (error) {
      this.log(`Health endpoint failed: ${error.message}`, 'error');
      return false;
    }
  }

  async testDemoMode() {
    this.log('Testing demo mode functionality...');
    
    const testPayload = {
      image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=',
      imageType: 'base64',
      demoMode: true
    };

    try {
      const response = await this.makeRequest('/api/analyze', {
        method: 'POST',
        body: testPayload
      });

      if (response.statusCode === 200) {
        this.log('Demo mode API responding correctly', 'success');
        
        if (response.data.items && Array.isArray(response.data.items)) {
          this.log(`Returned ${response.data.items.length} food items`);
          
          // Validate response structure
          const hasRequiredFields = response.data.items.every(item => 
            item.name && 
            typeof item.portion_grams === 'number' && 
            typeof item.calories_kcal === 'number' &&
            item.macros
          );
          
          if (hasRequiredFields) {
            this.log('Response structure is valid', 'success');
          } else {
            this.log('Response structure is invalid', 'error');
            return false;
          }
        }
        
        return true;
      } else {
        this.log(`Demo mode API returned status ${response.statusCode}`, 'error');
        if (response.data.error) {
          this.log(`Error: ${response.data.error}`, 'error');
        }
        return false;
      }
    } catch (error) {
      this.log(`Demo mode test failed: ${error.message}`, 'error');
      return false;
    }
  }

  async testErrorHandling() {
    this.log('Testing error handling...');
    
    try {
      // Test invalid request
      const response = await this.makeRequest('/api/analyze', {
        method: 'POST',
        body: { invalid: 'data' }
      });

      if (response.statusCode === 400) {
        this.log('Error handling working correctly (400 for invalid data)', 'success');
        return true;
      } else {
        this.log(`Expected 400 error, got ${response.statusCode}`, 'error');
        return false;
      }
    } catch (error) {
      this.log(`Error handling test failed: ${error.message}`, 'error');
      return false;
    }
  }

  async testCORS() {
    this.log('Testing CORS headers...');
    
    try {
      const response = await this.makeRequest('/api/health');
      
      const corsHeaders = [
        'access-control-allow-origin',
        'access-control-allow-methods',
        'access-control-allow-headers'
      ];
      
      const hasCORS = corsHeaders.some(header => 
        response.headers[header] || response.headers[header.toLowerCase()]
      );
      
      if (hasCORS) {
        this.log('CORS headers present', 'success');
        return true;
      } else {
        this.log('CORS headers missing', 'error');
        return false;
      }
    } catch (error) {
      this.log(`CORS test failed: ${error.message}`, 'error');
      return false;
    }
  }

  async runAllTests() {
    this.log(`Starting deployment verification for: ${this.baseUrl}`);
    this.log('='.repeat(60));
    
    const tests = [
      { name: 'Health Endpoint', fn: () => this.testHealthEndpoint() },
      { name: 'Demo Mode', fn: () => this.testDemoMode() },
      { name: 'Error Handling', fn: () => this.testErrorHandling() },
      { name: 'CORS Headers', fn: () => this.testCORS() }
    ];

    const results = [];
    
    for (const test of tests) {
      this.log(`\nRunning test: ${test.name}`);
      try {
        const result = await test.fn();
        results.push({ name: test.name, passed: result });
      } catch (error) {
        this.log(`Test ${test.name} threw error: ${error.message}`, 'error');
        results.push({ name: test.name, passed: false, error: error.message });
      }
    }

    // Summary
    this.log('\n' + '='.repeat(60));
    this.log('DEPLOYMENT VERIFICATION SUMMARY');
    this.log('='.repeat(60));
    
    const passed = results.filter(r => r.passed).length;
    const total = results.length;
    
    results.forEach(result => {
      const status = result.passed ? '✅ PASS' : '❌ FAIL';
      this.log(`${status} ${result.name}`);
      if (result.error) {
        this.log(`    Error: ${result.error}`);
      }
    });
    
    this.log(`\nOverall: ${passed}/${total} tests passed`);
    
    if (passed === total) {
      this.log('🎉 Deployment verification successful!', 'success');
      process.exit(0);
    } else {
      this.log('💥 Deployment verification failed!', 'error');
      process.exit(1);
    }
  }
}

// Main execution
async function main() {
  const args = process.argv.slice(2);
  let baseUrl = args[0];
  
  if (!baseUrl) {
    console.log('Usage: node verify-deployment.js <base-url>');
    console.log('Example: node verify-deployment.js https://your-app.vercel.app');
    console.log('Example: node verify-deployment.js http://localhost:3000');
    process.exit(1);
  }
  
  // Ensure URL has protocol
  if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
    baseUrl = 'https://' + baseUrl;
  }
  
  const verifier = new DeploymentVerifier(baseUrl);
  await verifier.runAllTests();
}

if (require.main === module) {
  main().catch(error => {
    console.error('❌ Verification script failed:', error.message);
    process.exit(1);
  });
}

module.exports = DeploymentVerifier;