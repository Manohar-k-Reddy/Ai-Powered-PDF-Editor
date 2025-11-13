# ScanScribe Pre-Deployment Checklist

This checklist ensures that all critical aspects of the ScanScribe application are verified before deploying to production. Complete each section and check off items as they are verified.

## Table of Contents

- [Security](#security)
- [Performance](#performance)
- [Monitoring](#monitoring)
- [Testing](#testing)
- [Configuration](#configuration)
- [Documentation](#documentation)
- [Final Verification](#final-verification)

---

## Security

### Environment Variables and Secrets

- [ ] All sensitive credentials are stored in environment variables (not hardcoded)
- [ ] Backend environment variables are configured in Azure Container Apps
  - [ ] `ENVIRONMENT=production`
  - [ ] `LOG_LEVEL=INFO`
  - [ ] `CORS_ORIGINS` includes only authorized frontend domains
  - [ ] No secrets or API keys in environment variables (use Azure Key Vault if needed)
- [ ] Frontend environment variables are configured in Vercel
  - [ ] `VITE_API_URL` points to production backend URL
  - [ ] `VITE_ENVIRONMENT=production`
- [ ] No `.env` files are committed to version control
- [ ] `.gitignore` includes all environment files (`.env`, `.env.local`, `.env.production`)

### CORS Configuration

- [ ] CORS origins are explicitly configured (no wildcards like `*` in production)
- [ ] Backend `CORS_ORIGINS` environment variable includes:
  - [ ] Vercel frontend domain (e.g., `https://scanscribe.vercel.app`)
  - [ ] Vercel preview domains (e.g., `https://*.vercel.app`)
  - [ ] Custom domain if configured
- [ ] CORS configuration in `azure-container-app.yaml` matches environment variables
- [ ] Preflight OPTIONS requests are handled correctly
- [ ] CORS credentials are enabled only if required

### HTTPS and Transport Security

- [ ] All API communications use HTTPS in production
- [ ] Azure Container Apps ingress is configured with `allowInsecure: false`
- [ ] Vercel automatically enforces HTTPS (verify in deployment settings)
- [ ] No mixed content warnings (HTTP resources loaded on HTTPS pages)
- [ ] Security headers are configured in `vercel.json`:
  - [ ] `X-Content-Type-Options: nosniff`
  - [ ] `X-Frame-Options: DENY`
  - [ ] `X-XSS-Protection: 1; mode=block`
  - [ ] `Referrer-Policy: strict-origin-when-cross-origin`
  - [ ] `Permissions-Policy` restricts unnecessary features

### Input Validation and Sanitization

- [ ] File upload size limits are enforced (backend: 50MB default)
- [ ] File type validation is implemented (only PDF files accepted)
- [ ] Mask data validation prevents injection attacks
- [ ] Text input is sanitized before rendering
- [ ] API endpoints validate request parameters
- [ ] Error messages don't expose sensitive information

### Authentication and Authorization (if applicable)

- [ ] User authentication is implemented (if required)
- [ ] API endpoints are protected with authentication middleware
- [ ] Session management is secure (httpOnly cookies, secure flag)
- [ ] Rate limiting is configured to prevent abuse
- [ ] CSRF protection is enabled for state-changing operations

### Container Security

- [ ] Docker image uses non-root user (`appuser` with UID 1000)
- [ ] Minimal base image is used (`python:3.11-slim`)
- [ ] No unnecessary packages are installed
- [ ] Multi-stage build removes build dependencies from runtime image
- [ ] Container registry credentials are stored securely
- [ ] Image scanning is performed (Azure Defender for Container Registry)

### Dependency Security

- [ ] All Python dependencies are up to date
- [ ] All npm dependencies are up to date
- [ ] No known vulnerabilities in dependencies:
  - [ ] Run `pip-audit` or `safety check` for Python
  - [ ] Run `npm audit` for Node.js
- [ ] Dependency versions are pinned in `requirements.txt` and `package-lock.json`

---

## Performance

### Docker Multi-Stage Build

- [ ] `backend/Dockerfile` uses multi-stage build
- [ ] Builder stage installs build dependencies (gcc, g++)
- [ ] Runtime stage contains only necessary dependencies
- [ ] Image size is optimized (check with `docker images`)
- [ ] Build cache is utilized effectively
- [ ] `.dockerignore` excludes unnecessary files

### Health Checks

- [ ] Backend exposes `/health` endpoint
  - [ ] Returns 200 OK with timestamp
  - [ ] Responds within 1 second
- [ ] Backend exposes `/ready` endpoint
  - [ ] Checks if inpainting model is loaded
  - [ ] Checks memory usage (<90%)
  - [ ] Checks disk usage (<90%)
  - [ ] Returns 503 if not ready
- [ ] Health check is configured in `Dockerfile`:
  - [ ] `HEALTHCHECK` command calls `/health` endpoint
  - [ ] Interval: 30s, Timeout: 10s, Start period: 40s, Retries: 3
- [ ] Health probes are configured in `azure-container-app.yaml`:
  - [ ] Liveness probe: `/health`, 30s interval
  - [ ] Readiness probe: `/ready`, 10s interval
  - [ ] Startup probe: `/health`, 5s interval, 12 retries

### Caching Headers

- [ ] Static assets have long cache headers (1 year immutable)
- [ ] `vercel.json` configures caching:
  - [ ] `/assets/*` cached for 1 year
  - [ ] `*.js` and `*.css` cached for 1 year
  - [ ] `/index.html` has `no-cache` to ensure updates
- [ ] API responses have appropriate cache headers
- [ ] ETags are used for conditional requests

### Resource Limits

- [ ] Backend container has appropriate resource limits:
  - [ ] CPU: 2.0 vCPU (adjust based on load testing)
  - [ ] Memory: 4Gi (adjust based on model size and usage)
- [ ] Auto-scaling is configured:
  - [ ] Min replicas: 1 (or 0 for cost savings)
  - [ ] Max replicas: 10 (adjust based on expected traffic)
  - [ ] HTTP concurrency: 10 requests per replica
  - [ ] CPU threshold: 70%
  - [ ] Memory threshold: 80%
- [ ] Gunicorn worker configuration is optimized:
  - [ ] Workers: 3 (adjust based on CPU cores)
  - [ ] Worker class: `uvicorn.workers.UvicornWorker`
  - [ ] Timeout: 120s
  - [ ] Graceful timeout: 30s

### Frontend Optimization

- [ ] Code splitting is implemented (React.lazy)
- [ ] Lazy loading for heavy components (CanvasEditor, DocumentUpload)
- [ ] Bundle size is under 500KB initial load
- [ ] Vite build configuration is optimized:
  - [ ] Terser minification enabled
  - [ ] `drop_console: true` in production
  - [ ] Manual chunks for vendor splitting
  - [ ] Gzip and Brotli compression enabled
- [ ] Service worker caching is configured (PWA)
- [ ] Images are optimized and lazy-loaded
- [ ] Web Vitals tracking is implemented

### Database and Storage (if applicable)

- [ ] Database connection pooling is configured
- [ ] Indexes are created for frequently queried fields
- [ ] Temporary files are cleaned up regularly
- [ ] Session cleanup is scheduled (default: 1 hour timeout)
- [ ] Persistent storage is configured for session data (Azure Files)

---

## Monitoring

### Structured Logging

- [ ] Backend uses structured JSON logging
- [ ] Log format includes:
  - [ ] Timestamp
  - [ ] Log level
  - [ ] Logger name
  - [ ] Message
  - [ ] Module, function, line number
  - [ ] Exception info (if applicable)
  - [ ] Request ID (for tracing)
- [ ] Log sampling is configured (10% in production)
- [ ] Log level is set to `INFO` in production
- [ ] Sensitive data is not logged (PII, secrets, passwords)
- [ ] Request tracing middleware adds unique request IDs
- [ ] Request start and completion are logged with duration

### Metrics Endpoint

- [ ] Backend exposes `/metrics` endpoint
- [ ] Prometheus-compatible metrics are available:
  - [ ] `scanscribe_request_count_total` (Counter)
  - [ ] `scanscribe_request_duration_seconds` (Histogram)
  - [ ] `scanscribe_inpainting_duration_seconds` (Histogram)
  - [ ] `scanscribe_active_requests` (Gauge)
  - [ ] `scanscribe_model_memory_usage_bytes` (Gauge)
- [ ] Metrics endpoint is accessible (test with `curl`)
- [ ] Metrics are being collected by Azure Monitor (if configured)

### Error Tracking

- [ ] Frontend has ErrorBoundary component
- [ ] Errors are logged to console in development
- [ ] Errors are sent to `/api/log-error` endpoint in production
- [ ] Backend logs all exceptions with stack traces
- [ ] Request context is included in error logs (request ID, user, endpoint)
- [ ] Error rates are monitored (alert if >1%)

### Application Insights (Optional)

- [ ] Application Insights resource is created in Azure
- [ ] Instrumentation key is configured in backend environment variables
- [ ] OpenCensus is configured for trace export
- [ ] Custom metrics are tracked:
  - [ ] Inpainting duration
  - [ ] Export file size
- [ ] Telemetry is visible in Azure Portal

### Web Vitals Tracking

- [ ] Frontend tracks Core Web Vitals:
  - [ ] LCP (Largest Contentful Paint)
  - [ ] FID (First Input Delay)
  - [ ] CLS (Cumulative Layout Shift)
  - [ ] FCP (First Contentful Paint)
  - [ ] TTFB (Time to First Byte)
- [ ] Metrics are sent to `/api/analytics` endpoint
- [ ] Vercel Analytics is enabled (if using Pro plan)
- [ ] Performance targets are met:
  - [ ] LCP < 2.5s
  - [ ] FID < 100ms
  - [ ] CLS < 0.1

### Alerts Configuration

- [ ] Azure Monitor alerts are configured:
  - [ ] High error rate (>1% over 5 minutes)
  - [ ] Slow response time (P95 > 5s)
  - [ ] High memory usage (>90%)
  - [ ] Container restarts
- [ ] Action group is configured for notifications
- [ ] Email/Slack/Discord notifications are set up
- [ ] Alert severity levels are appropriate
- [ ] On-call rotation is defined (if applicable)

---

## Testing

### Unit Tests

- [ ] Backend unit tests are passing
  - [ ] Run: `pytest backend/tests/`
  - [ ] Coverage: >80% (check with `pytest --cov`)
- [ ] Frontend unit tests are passing (if implemented)
  - [ ] Run: `npm test -- --run`
- [ ] Critical functions have test coverage:
  - [ ] Inpainting service
  - [ ] PDF processor
  - [ ] Export service
  - [ ] API endpoints

### Integration Tests

- [ ] Backend integration tests are passing
  - [ ] Health check endpoints (`/health`, `/ready`)
  - [ ] Metrics endpoint (`/metrics`)
  - [ ] Upload workflow
  - [ ] Inpainting workflow
  - [ ] Export workflow
- [ ] API contract tests verify request/response formats
- [ ] CORS configuration is tested with frontend domain

### End-to-End Tests

- [ ] Complete user workflows are tested:
  - [ ] Upload PDF → View pages → Inpaint → Export
  - [ ] Multiple inpainting operations on same page
  - [ ] Export with compression options
  - [ ] Error handling and recovery
- [ ] Tests pass on staging environment
- [ ] Tests cover both desktop and mobile viewports

### Load Testing

- [ ] Load testing is performed with realistic traffic:
  - [ ] Concurrent users: 10-50
  - [ ] Requests per second: 10-100
  - [ ] Duration: 10-30 minutes
- [ ] Performance metrics are acceptable:
  - [ ] P95 response time < 5s
  - [ ] Error rate < 1%
  - [ ] No memory leaks
  - [ ] Auto-scaling works correctly
- [ ] Load testing tools used (e.g., Apache JMeter, k6, Locust)

### Security Testing

- [ ] OWASP Top 10 vulnerabilities are checked
- [ ] SQL injection testing (if using database)
- [ ] XSS (Cross-Site Scripting) testing
- [ ] CSRF (Cross-Site Request Forgery) testing
- [ ] File upload security testing (malicious files, size limits)
- [ ] Rate limiting is tested and working

### Browser Compatibility

- [ ] Frontend tested on major browsers:
  - [ ] Chrome (latest)
  - [ ] Firefox (latest)
  - [ ] Safari (latest)
  - [ ] Edge (latest)
- [ ] Mobile responsiveness tested:
  - [ ] iOS Safari
  - [ ] Android Chrome
  - [ ] Various screen sizes (320px - 1920px)
- [ ] No console errors or warnings

### Accessibility Testing

- [ ] WCAG 2.1 Level AA compliance
- [ ] Keyboard navigation works
- [ ] Screen reader compatibility (NVDA, JAWS, VoiceOver)
- [ ] Color contrast meets standards
- [ ] ARIA labels are present
- [ ] Focus indicators are visible

---

## Configuration

### Backend Configuration

- [ ] `backend/Dockerfile` is production-ready
- [ ] `backend/gunicorn.conf.py` is configured correctly
- [ ] `backend/requirements.txt` has all dependencies
- [ ] `azure-container-app.yaml` is configured:
  - [ ] Correct image reference
  - [ ] Correct resource limits
  - [ ] Correct environment variables
  - [ ] Correct health probes
  - [ ] Correct scaling rules
  - [ ] Correct CORS policy
- [ ] Azure Container Registry is created
- [ ] Container Apps environment is created

### Frontend Configuration

- [ ] `frontend/vite.config.ts` is optimized for production
- [ ] `frontend/package.json` has correct build scripts
- [ ] `vercel.json` is configured:
  - [ ] Correct build settings
  - [ ] Correct routes (API proxy)
  - [ ] Correct security headers
  - [ ] Correct cache headers
  - [ ] Correct environment variables
- [ ] Vercel project is created and linked

### DNS and Domain Configuration (if applicable)

- [ ] Custom domain is configured in Vercel
- [ ] DNS records are updated (A, CNAME)
- [ ] SSL certificate is provisioned
- [ ] Domain verification is complete
- [ ] Redirect from www to non-www (or vice versa)

### CI/CD Configuration (if applicable)

- [ ] GitHub Actions workflows are configured
- [ ] Azure credentials are stored in GitHub Secrets
- [ ] Automated tests run on pull requests
- [ ] Automated deployment on merge to main
- [ ] Rollback procedure is documented

---

## Documentation

### Deployment Documentation

- [ ] `docs/DEPLOYMENT.md` is complete and accurate
- [ ] All Azure CLI commands are tested
- [ ] All environment variables are documented
- [ ] Rollback procedures are documented
- [ ] Troubleshooting section is comprehensive

### Monitoring Documentation

- [ ] `docs/MONITORING.md` is complete and accurate
- [ ] Dashboard setup instructions are clear
- [ ] Alert configuration is documented
- [ ] Log query examples are provided
- [ ] Troubleshooting guides are included

### API Documentation

- [ ] API endpoints are documented (OpenAPI/Swagger)
- [ ] Request/response formats are specified
- [ ] Error codes and messages are documented
- [ ] Rate limits are documented
- [ ] Authentication requirements are documented (if applicable)

### User Documentation

- [ ] README.md is updated with deployment info
- [ ] User guide is available (if needed)
- [ ] Known issues are documented
- [ ] Support contact information is provided

---

## Final Verification

### Pre-Deployment Smoke Tests

- [ ] Backend health check responds: `curl https://backend-url/health`
- [ ] Backend readiness check responds: `curl https://backend-url/ready`
- [ ] Backend metrics endpoint responds: `curl https://backend-url/metrics`
- [ ] Frontend loads successfully: `curl https://frontend-url`
- [ ] Frontend can connect to backend API
- [ ] CORS is working (no errors in browser console)
- [ ] File upload works end-to-end
- [ ] Inpainting works end-to-end
- [ ] Export works with both compression options

### Staging Environment Verification

- [ ] Application is deployed to staging environment
- [ ] All features work in staging
- [ ] Performance is acceptable in staging
- [ ] No errors in logs
- [ ] Monitoring is working in staging
- [ ] Alerts are triggered correctly in staging

### Production Readiness Review

- [ ] All checklist items are completed
- [ ] Team has reviewed and approved deployment
- [ ] Rollback plan is ready
- [ ] On-call engineer is available
- [ ] Deployment window is scheduled (if needed)
- [ ] Stakeholders are notified

### Post-Deployment Verification

- [ ] Application is accessible at production URL
- [ ] Health checks are passing
- [ ] Metrics are being collected
- [ ] Logs are being generated
- [ ] Alerts are configured and working
- [ ] No errors in production logs (first 30 minutes)
- [ ] Performance metrics are acceptable
- [ ] User acceptance testing is complete

### Rollback Readiness

- [ ] Previous revision is available in Azure Container Apps
- [ ] Rollback commands are documented and tested
- [ ] Rollback script is ready (`rollback.sh`)
- [ ] Team knows how to execute rollback
- [ ] Database migrations are reversible (if applicable)

---

## Sign-Off

### Deployment Team

- [ ] **Developer**: _________________ Date: _______
- [ ] **DevOps Engineer**: _________________ Date: _______
- [ ] **QA Engineer**: _________________ Date: _______
- [ ] **Security Engineer**: _________________ Date: _______
- [ ] **Product Manager**: _________________ Date: _______

### Deployment Approval

- [ ] **Approved for Production Deployment**
- [ ] **Deployment Date**: _______
- [ ] **Deployment Time**: _______
- [ ] **Deployed By**: _______

---

## Notes and Comments

Use this section to document any deviations from the checklist, known issues, or special considerations:

```
[Add notes here]
```

---

## References

- [Deployment Guide](./DEPLOYMENT.md)
- [Monitoring Guide](./MONITORING.md)
- [Azure Container Apps Documentation](https://docs.microsoft.com/azure/container-apps/)
- [Vercel Documentation](https://vercel.com/docs)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)

---

**Document Version:** 1.0  
**Last Updated:** 2024-01-01  
**Maintained By:** ScanScribe Team

This checklist should be reviewed and updated regularly to reflect changes in the application, infrastructure, and best practices.
