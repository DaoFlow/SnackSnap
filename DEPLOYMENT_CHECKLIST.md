# SnackSnap Deployment Checklist

Use this checklist to ensure a successful deployment of SnackSnap.

## Pre-Deployment Checklist

### 🔧 Environment Setup
- [ ] OpenAI API key obtained from [OpenAI Platform](https://platform.openai.com/api-keys)
- [ ] Vercel account created at [vercel.com](https://vercel.com)
- [ ] Git repository is up to date
- [ ] All environment variables documented in `.env.example`

### 🧪 Local Testing
- [ ] `npm install` completed successfully
- [ ] `npm run build` passes without errors
- [ ] `npm test` passes all tests
- [ ] `npm run test:coverage` shows >80% coverage
- [ ] Health endpoint responds: `npm run health`
- [ ] Demo mode works: `npm run test:api`
- [ ] Local verification passes: `npm run verify:local`

### 🔒 Security Review
- [ ] No `.env` files committed to git
- [ ] `.gitignore` includes environment files
- [ ] Rate limiting configured appropriately
- [ ] CORS origins restricted (if needed)
- [ ] Demo authentication configured (if needed)
- [ ] No sensitive data in error responses

## Deployment Steps

### Method 1: Vercel CLI (Recommended)

1. **Install Vercel CLI**
   ```bash
   npm install -g vercel
   ```

2. **Login to Vercel**
   ```bash
   vercel login
   ```

3. **Deploy**
   ```bash
   npm run deploy
   ```

4. **Set Environment Variables**
   ```bash
   vercel env add OPENAI_API_KEY
   vercel env add NODE_ENV
   # Add other variables as needed
   ```

5. **Redeploy with Environment Variables**
   ```bash
   npm run deploy
   ```

### Method 2: GitHub Integration

1. **Connect Repository**
   - Go to [vercel.com/dashboard](https://vercel.com/dashboard)
   - Click "New Project"
   - Import your GitHub repository

2. **Configure Environment Variables**
   - In project settings → Environment Variables
   - Add all required variables from `.env.example`

3. **Deploy**
   - Push to main branch
   - Vercel deploys automatically

## Post-Deployment Verification

### 🏥 Health Checks
- [ ] Health endpoint responds: `curl https://your-app.vercel.app/api/health`
- [ ] System status is "healthy" or "degraded"
- [ ] OpenAI service status is "healthy" (if API key configured)
- [ ] Demo service status is "healthy"

### 🧪 Functional Testing
- [ ] Demo mode test passes:
  ```bash
  curl -X POST https://your-app.vercel.app/api/analyze \
    -H "Content-Type: application/json" \
    -d '{"image":"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ...","imageType":"base64","demoMode":true}'
  ```

- [ ] Production mode test passes (if OpenAI configured):
  ```bash
  curl -X POST https://your-app.vercel.app/api/analyze \
    -H "Content-Type: application/json" \
    -d '{"image":"https://example.com/food.jpg","imageType":"url"}'
  ```

- [ ] Error handling works:
  ```bash
  curl -X POST https://your-app.vercel.app/api/analyze \
    -H "Content-Type: application/json" \
    -d '{"invalid":"data"}'
  # Should return 400 error
  ```

### 🔍 Automated Verification
- [ ] Run deployment verification script:
  ```bash
  node scripts/verify-deployment.js https://your-app.vercel.app
  ```
- [ ] All tests pass (4/4)

### 📊 Performance Testing
- [ ] Response time < 5s for production mode
- [ ] Response time < 100ms for demo mode
- [ ] Rate limiting works (test with 11+ requests/minute)
- [ ] Memory usage is reasonable (check health endpoint)

## Monitoring Setup

### 🔔 Uptime Monitoring
- [ ] Configure uptime monitoring service (Uptime Robot, Pingdom, etc.)
- [ ] Monitor URL: `https://your-app.vercel.app/api/health`
- [ ] Alert on non-200 status codes
- [ ] Check interval: 5 minutes

### 📈 Performance Monitoring
- [ ] Monitor response times via health endpoint
- [ ] Set up alerts for degraded performance
- [ ] Monitor OpenAI API usage and costs
- [ ] Track error rates and patterns

### 🚨 Error Alerting
- [ ] Configure error tracking (Sentry, LogRocket, etc.)
- [ ] Set up alerts for 5xx errors
- [ ] Monitor rate limit violations
- [ ] Track OpenAI API failures

## Production Checklist

### 🔒 Security Hardening
- [ ] `HEALTH_CHECK_DETAILED=false` in production
- [ ] `LOG_LEVEL=error` or `warn` in production
- [ ] CORS origins restricted to your domains
- [ ] Rate limiting appropriate for expected traffic
- [ ] Demo authentication enabled if publicly accessible

### 📋 Documentation
- [ ] README.md updated with deployment URL
- [ ] API documentation accessible
- [ ] Environment variables documented
- [ ] Troubleshooting guide available

### 🎯 Go-Live
- [ ] DNS configured (if using custom domain)
- [ ] SSL certificate active
- [ ] CDN configured (if needed)
- [ ] Backup and recovery plan documented

## Rollback Plan

If deployment fails:

1. **Immediate Rollback**
   ```bash
   vercel rollback
   ```

2. **Check Logs**
   ```bash
   vercel logs your-app-url
   ```

3. **Fix Issues Locally**
   - Test fixes with `npm run verify:local`
   - Ensure all tests pass

4. **Redeploy**
   ```bash
   npm run deploy
   ```

## Maintenance

### Regular Tasks
- [ ] Monitor API usage and costs
- [ ] Update dependencies monthly
- [ ] Review and rotate API keys quarterly
- [ ] Check uptime and performance metrics
- [ ] Update documentation as needed

### Scaling Considerations
- [ ] Monitor rate limiting effectiveness
- [ ] Consider implementing request queuing
- [ ] Upgrade OpenAI plan as needed
- [ ] Implement caching for common requests

---

## Quick Reference

**Health Check**: `https://your-app.vercel.app/api/health`
**Demo Test**: `npm run test:api` (update URL for production)
**Verification**: `node scripts/verify-deployment.js https://your-app.vercel.app`
**Logs**: `vercel logs your-app-url`
**Rollback**: `vercel rollback`

---

✅ **Deployment Complete!** Your SnackSnap API is ready to transform food photos into nutrition data.