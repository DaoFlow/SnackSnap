/**
 * Basic Authentication Utilities for Demo Access
 * 
 * Provides simple HTTP Basic Auth for demo mode access control.
 * Used to protect demo endpoints during hackathon presentations.
 */

import { NextApiRequest } from 'next';

// Demo credentials (in production, these should be environment variables)
const DEMO_USERNAME = process.env.DEMO_USERNAME || 'demo';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'snacksnap2024';

export interface AuthResult {
  authenticated: boolean;
  error?: string;
}

/**
 * Validates basic authentication credentials
 */
export function validateBasicAuth(req: NextApiRequest): AuthResult {
  const authHeader = req.headers.authorization;
  
  if (!authHeader) {
    return {
      authenticated: false,
      error: 'Authorization header missing'
    };
  }
  
  if (!authHeader.startsWith('Basic ')) {
    return {
      authenticated: false,
      error: 'Invalid authorization scheme. Use Basic authentication'
    };
  }
  
  try {
    // Extract and decode credentials
    const base64Credentials = authHeader.slice(6); // Remove 'Basic ' prefix
    const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
    const [username, password] = credentials.split(':');
    
    if (!username || !password) {
      return {
        authenticated: false,
        error: 'Invalid credentials format'
      };
    }
    
    // Validate credentials (use environment variables or defaults)
    const expectedUsername = process.env.DEMO_USERNAME || DEMO_USERNAME;
    const expectedPassword = process.env.DEMO_PASSWORD || DEMO_PASSWORD;
    
    if (username === expectedUsername && password === expectedPassword) {
      return { authenticated: true };
    }
    
    return {
      authenticated: false,
      error: 'Invalid username or password'
    };
    
  } catch (error) {
    return {
      authenticated: false,
      error: 'Failed to decode credentials'
    };
  }
}

/**
 * Checks if demo mode authentication is required
 */
export function isDemoAuthRequired(demoMode?: boolean): boolean {
  // Only require auth for demo mode if DEMO_AUTH_REQUIRED is set
  const authRequired = process.env.DEMO_AUTH_REQUIRED === 'true';
  return authRequired && demoMode === true;
}

/**
 * Creates WWW-Authenticate header for 401 responses
 */
export function createAuthChallenge(): string {
  return 'Basic realm="SnackSnap Demo Access", charset="UTF-8"';
}