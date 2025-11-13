# ScanScribe Monitoring Setup Guide

This guide provides comprehensive instructions for setting up monitoring and observability for the ScanScribe application in production.

## Table of Contents

1. [Overview](#overview)
2. [Backend Monitoring (Azure Monitor)](#backend-monitoring-azure-monitor)
3. [Frontend Monitoring (Vercel Analytics)](#frontend-monitoring-vercel-analytics)
4. [Alert Configuration](#alert-configuration)
5. [Dashboard Setup](#dashboard-setup)
6. [Troubleshooting](#troubleshooting)

---

## Overview

ScanScribe uses a multi-layered monitoring approach:

- **Backend (Azure Container Apps)**: Azure Monitor with Application Insights for metrics, logs, and traces
- **Frontend (Vercel)**: Vercel Analytics for Web Vitals and user experience metrics
- **Custom Metrics**: Prometheus-compatible metrics exposed at `/metrics` endpoint

### Key Metrics to Monitor

**Backend**:
- Request count and error rates
- Response time (P50, P95, P99)
- Inpainting operation duration
- Memory and CPU usage
- Active requests (concurrent load)

**Frontend**:
- Core Web Vitals (LCP, FID, CLS, FCP, TTFB)
- Page load time
- API request success rates
- User engagement metrics

---

## Backend Monitoring (Azure Monitor)

### Prerequisites

- Azure subscription with Container Apps environment deployed
- Application Insights resource created
- Backend deployed with `APPINSIGHTS_INSTRUMENTATION_KEY` environment variable

### Step 1: Create Application Insights Resource

```bash
# Create Application Insights resource
az monitor app-insights component create \
  --app scanscribe-backend \
  --location eastus \
  --resource-group scanscribe-rg \
  --application-type web

# Get instrumentation key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --app scanscribe-backend \
  --resource-group scanscribe-rg \
  --query instrumentationKey \
  --output tsv)

echo "Instrumentation Key: $INSTRUMENTATION_KEY"
```

### Step 2: Configure Backend Environment Variables

Update your Azure Container App with the instrumentation key:

```bash
az containerapp update \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --set-env-vars "APPINSIGHTS_INSTRUMENTATION_KEY=$INSTRUMENTATION_KEY"
```

### Step 3: Verify Metrics Collection

The backend exposes Prometheus metrics at `/metrics`. Verify it's working:

```bash
# Get your backend URL
BACKEND_URL=$(az containerapp show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --query properties.configuration.ingress.fqdn \
  --output tsv)

# Check metrics endpoint
curl https://$BACKEND_URL/metrics
```

Expected output should include metrics like:
```
# HELP scanscribe_request_count_total Total number of requests
# TYPE scanscribe_request_count_total counter
scanscribe_request_count_total{method="POST",endpoint="/api/inpaint",status="200"} 42.0

# HELP scanscribe_request_duration_seconds Request duration in seconds
# TYPE scanscribe_request_duration_seconds histogram
scanscribe_request_duration_seconds_bucket{method="POST",endpoint="/api/inpaint",le="0.5"} 10.0
```

### Step 4: Create Azure Monitor Dashboard

#### Option A: Using Azure Portal

1. Navigate to [Azure Portal](https://portal.azure.com)
2. Go to **Dashboards** → **New dashboard**
3. Name it "ScanScribe Backend Monitoring"
4. Add the following tiles:

**Tile 1: Request Rate**
- Type: Metrics chart
- Resource: Application Insights (scanscribe-backend)
- Metric: `requests/count`
- Aggregation: Sum
- Time range: Last 24 hours
- Chart type: Line chart

**Tile 2: Response Time (P95)**
- Type: Metrics chart
- Resource: Application Insights
- Metric: `requests/duration`
- Aggregation: 95th percentile
- Time range: Last 24 hours
- Chart type: Line chart

**Tile 3: Error Rate**
- Type: Metrics chart
- Resource: Application Insights
- Metric: `requests/failed`
- Aggregation: Sum
- Time range: Last 24 hours
- Chart type: Area chart

**Tile 4: Inpainting Duration**
- Type: Logs query
- Query:
```kusto
customMetrics
| where name == "inpainting_duration"
| summarize 
    P50 = percentile(value, 50),
    P95 = percentile(value, 95),
    P99 = percentile(value, 99)
    by bin(timestamp, 5m)
| render timechart
```

**Tile 5: Memory Usage**
- Type: Metrics chart
- Resource: Container App
- Metric: `WorkingSetBytes`
- Aggregation: Average
- Time range: Last 24 hours

**Tile 6: CPU Usage**
- Type: Metrics chart
- Resource: Container App
- Metric: `UsageNanoCores`
- Aggregation: Average
- Time range: Last 24 hours

**Tile 7: Active Requests**
- Type: Logs query
- Query:
```kusto
customMetrics
| where name == "active_requests"
| summarize avg(value) by bin(timestamp, 1m)
| render timechart
```

**Tile 8: Top Errors**
- Type: Logs query
- Query:
```kusto
exceptions
| where timestamp > ago(24h)
| summarize count() by type, outerMessage
| order by count_ desc
| take 10
```

#### Option B: Using Azure CLI (Automated)

Create a dashboard JSON file:

```bash
cat > dashboard.json << 'EOF'
{
  "lenses": {
    "0": {
      "order": 0,
      "parts": {
        "0": {
          "position": {"x": 0, "y": 0, "colSpan": 6, "rowSpan": 4},
          "metadata": {
            "type": "Extension/HubsExtension/PartType/MonitorChartPart",
            "settings": {
              "content": {
                "options": {
                  "chart": {
                    "metrics": [{
                      "resourceMetadata": {"id": "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/microsoft.insights/components/scanscribe-backend"},
                      "name": "requests/count",
                      "aggregationType": 7,
                      "namespace": "microsoft.insights/components",
                      "metricVisualization": {"displayName": "Server requests"}
                    }],
                    "title": "Request Rate",
                    "titleKind": 1,
                    "visualization": {"chartType": 2}
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
EOF

# Deploy dashboard
az portal dashboard create \
  --name "ScanScribe Backend Monitoring" \
  --resource-group scanscribe-rg \
  --input-path dashboard.json \
  --location eastus
```

### Step 5: Query Useful Logs

**View Recent Errors**:
```kusto
traces
| where severityLevel >= 3  // Warning and above
| where timestamp > ago(1h)
| project timestamp, message, severityLevel, customDimensions
| order by timestamp desc
```

**Inpainting Performance**:
```kusto
customMetrics
| where name == "inpainting_duration"
| summarize 
    avg(value), 
    percentile(value, 50), 
    percentile(value, 95), 
    percentile(value, 99)
| project 
    AvgDuration = avg_value,
    P50 = percentile_value_50,
    P95 = percentile_value_95,
    P99 = percentile_value_99
```

**Request Tracing**:
```kusto
traces
| where customDimensions.request_id != ""
| where timestamp > ago(1h)
| project 
    timestamp,
    request_id = tostring(customDimensions.request_id),
    method = tostring(customDimensions.method),
    path = tostring(customDimensions.path),
    status_code = tostring(customDimensions.status_code),
    duration_ms = tostring(customDimensions.duration_ms)
| order by timestamp desc
```

**Error Rate by Endpoint**:
```kusto
requests
| where timestamp > ago(24h)
| summarize 
    total = count(),
    errors = countif(success == false)
    by name
| extend error_rate = (errors * 100.0) / total
| order by error_rate desc
```

---

## Frontend Monitoring (Vercel Analytics)

### Step 1: Enable Vercel Analytics

1. Navigate to your Vercel project dashboard
2. Go to **Settings** → **Analytics**
3. Click **Enable Analytics**
4. Choose plan:
   - **Hobby**: Free, basic Web Vitals
   - **Pro**: Advanced metrics, custom events

### Step 2: Install Analytics Package (Already Implemented)

The frontend already has Web Vitals tracking implemented in `frontend/src/utils/webVitals.ts` and `frontend/src/main.tsx`.

Verify the implementation:

```typescript
// frontend/src/utils/webVitals.ts
import { onCLS, onFID, onFCP, onLCP, onTTFB } from 'web-vitals';

export function reportWebVitals() {
  const sendToAnalytics = (metric: any) => {
    const body = JSON.stringify(metric);
    const url = '/api/analytics';

    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, body);
    } else {
      fetch(url, { body, method: 'POST', keepalive: true });
    }
  };

  onCLS(sendToAnalytics);
  onFID(sendToAnalytics);
  onFCP(sendToAnalytics);
  onLCP(sendToAnalytics);
  onTTFB(sendToAnalytics);
}
```

### Step 3: View Analytics Dashboard

1. Go to your Vercel project
2. Click **Analytics** tab
3. View metrics:
   - **Real Experience Score**: Overall performance score
   - **Core Web Vitals**: LCP, FID, CLS
   - **Page Load Time**: Time to interactive
   - **Traffic**: Visitors and page views

### Step 4: Set Up Custom Events (Optional)

Track custom user actions:

```typescript
// Add to frontend/src/utils/analytics.ts
export function trackEvent(eventName: string, properties?: Record<string, any>) {
  if (import.meta.env.PROD) {
    fetch('/api/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: eventName,
        properties,
        timestamp: Date.now()
      }),
      keepalive: true
    });
  }
}

// Usage examples:
trackEvent('pdf_uploaded', { pages: 5, size_mb: 2.3 });
trackEvent('inpainting_completed', { duration_ms: 3200 });
trackEvent('pdf_exported', { compressed: true, size_mb: 1.8 });
```

### Step 5: Monitor Web Vitals Thresholds

**Good Performance Targets**:
- **LCP (Largest Contentful Paint)**: < 2.5s
- **FID (First Input Delay)**: < 100ms
- **CLS (Cumulative Layout Shift)**: < 0.1
- **FCP (First Contentful Paint)**: < 1.8s
- **TTFB (Time to First Byte)**: < 600ms

Monitor these in Vercel Analytics dashboard and set up alerts if metrics degrade.

---

## Alert Configuration

### Backend Alerts (Azure Monitor)

#### Alert 1: High Error Rate (>1%)

```bash
# Create action group for notifications
az monitor action-group create \
  --name scanscribe-alerts \
  --resource-group scanscribe-rg \
  --short-name scanalert \
  --email-receiver \
    name=admin \
    email-address=admin@example.com

# Create alert rule for error rate
az monitor metrics alert create \
  --name "High Error Rate" \
  --resource-group scanscribe-rg \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/microsoft.insights/components/scanscribe-backend" \
  --condition "avg requests/failed > 1" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action scanscribe-alerts \
  --description "Alert when error rate exceeds 1% over 5 minutes"
```

**Alternative: Using Kusto Query**:

```bash
az monitor scheduled-query create \
  --name "High Error Rate Alert" \
  --resource-group scanscribe-rg \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/microsoft.insights/components/scanscribe-backend" \
  --condition "count > 0" \
  --condition-query "requests | where timestamp > ago(5m) | summarize total = count(), errors = countif(success == false) | extend error_rate = (errors * 100.0) / total | where error_rate > 1" \
  --description "Triggers when error rate exceeds 1%" \
  --evaluation-frequency 5m \
  --window-size 5m \
  --action-groups "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/microsoft.insights/actionGroups/scanscribe-alerts" \
  --severity 2
```

#### Alert 2: Slow Response Time (P95 > 5s)

```bash
az monitor scheduled-query create \
  --name "Slow Response Time Alert" \
  --resource-group scanscribe-rg \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/microsoft.insights/components/scanscribe-backend" \
  --condition "count > 0" \
  --condition-query "requests | where timestamp > ago(5m) | summarize p95 = percentile(duration, 95) | where p95 > 5000" \
  --description "Triggers when P95 response time exceeds 5 seconds" \
  --evaluation-frequency 5m \
  --window-size 5m \
  --action-groups "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/microsoft.insights/actionGroups/scanscribe-alerts" \
  --severity 2
```

#### Alert 3: High Memory Usage (>90%)

```bash
az monitor metrics alert create \
  --name "High Memory Usage" \
  --resource-group scanscribe-rg \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/Microsoft.App/containerApps/scanscribe-backend" \
  --condition "avg WorkingSetBytes > 3600000000" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action scanscribe-alerts \
  --description "Alert when memory usage exceeds 90% of 4GB limit (3.6GB)"
```

#### Alert 4: Container Restart

```bash
az monitor metrics alert create \
  --name "Container Restart" \
  --resource-group scanscribe-rg \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/scanscribe-rg/providers/Microsoft.App/containerApps/scanscribe-backend" \
  --condition "total Restarts > 0" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action scanscribe-alerts \
  --description "Alert when container restarts occur"
```

### Frontend Alerts (Vercel)

Vercel doesn't support automated alerts via CLI, but you can configure them in the dashboard:

1. Go to **Project Settings** → **Notifications**
2. Enable **Deployment Notifications**
3. Enable **Performance Degradation Alerts**
4. Configure Slack/Discord/Email webhooks

**Manual Monitoring**:
- Check Vercel Analytics dashboard daily
- Set calendar reminders to review Web Vitals weekly
- Monitor deployment success rates

---

## Dashboard Setup

### Complete Backend Dashboard Configuration

Here's a comprehensive dashboard JSON template you can import:

```json
{
  "properties": {
    "lenses": {
      "0": {
        "order": 0,
        "parts": {
          "0": {
            "position": {"x": 0, "y": 0, "colSpan": 6, "rowSpan": 4},
            "metadata": {
              "type": "Extension/HubsExtension/PartType/MonitorChartPart",
              "settings": {
                "content": {
                  "options": {
                    "chart": {
                      "title": "Request Rate (requests/min)",
                      "titleKind": 1
                    }
                  }
                }
              }
            }
          },
          "1": {
            "position": {"x": 6, "y": 0, "colSpan": 6, "rowSpan": 4},
            "metadata": {
              "type": "Extension/HubsExtension/PartType/MonitorChartPart",
              "settings": {
                "content": {
                  "options": {
                    "chart": {
                      "title": "Response Time P95 (ms)",
                      "titleKind": 1
                    }
                  }
                }
              }
            }
          },
          "2": {
            "position": {"x": 0, "y": 4, "colSpan": 6, "rowSpan": 4},
            "metadata": {
              "type": "Extension/HubsExtension/PartType/MonitorChartPart",
              "settings": {
                "content": {
                  "options": {
                    "chart": {
                      "title": "Error Rate (%)",
                      "titleKind": 1
                    }
                  }
                }
              }
            }
          },
          "3": {
            "position": {"x": 6, "y": 4, "colSpan": 6, "rowSpan": 4},
            "metadata": {
              "type": "Extension/HubsExtension/PartType/MonitorChartPart",
              "settings": {
                "content": {
                  "options": {
                    "chart": {
                      "title": "Inpainting Duration (s)",
                      "titleKind": 1
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "metadata": {
      "model": {
        "timeRange": {
          "value": {
            "relative": {
              "duration": 24,
              "timeUnit": 1
            }
          },
          "type": "MsPortalFx.Composition.Configuration.ValueTypes.TimeRange"
        }
      }
    }
  },
  "name": "ScanScribe Backend Monitoring",
  "type": "Microsoft.Portal/dashboards",
  "location": "eastus",
  "tags": {
    "hidden-title": "ScanScribe Backend Monitoring"
  }
}
```

Save this as `azure-dashboard.json` and deploy:

```bash
az portal dashboard create \
  --name "ScanScribe-Backend-Monitoring" \
  --resource-group scanscribe-rg \
  --input-path azure-dashboard.json \
  --location eastus
```

### Grafana Dashboard (Alternative)

If you prefer Grafana, you can scrape the `/metrics` endpoint:

1. Deploy Prometheus to scrape metrics
2. Configure Prometheus to scrape backend `/metrics` endpoint
3. Import Grafana dashboard template

**Prometheus Configuration** (`prometheus.yml`):

```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'scanscribe-backend'
    static_configs:
      - targets: ['scanscribe-backend.azurecontainerapps.io']
    metrics_path: '/metrics'
    scheme: 'https'
```

---

## Troubleshooting

### Issue: No Metrics Appearing in Azure Monitor

**Possible Causes**:
1. Instrumentation key not set correctly
2. Backend not sending telemetry
3. Network connectivity issues

**Solutions**:
```bash
# Verify environment variable is set
az containerapp show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --query properties.template.containers[0].env

# Check backend logs for telemetry errors
az containerapp logs show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --tail 100

# Test metrics endpoint manually
curl https://your-backend-url.azurecontainerapps.io/metrics
```

### Issue: High Memory Usage Alerts

**Investigation Steps**:
```bash
# Check current memory usage
az containerapp show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --query properties.template.containers[0].resources

# View memory metrics
az monitor metrics list \
  --resource /subscriptions/{sub-id}/resourceGroups/scanscribe-rg/providers/Microsoft.App/containerApps/scanscribe-backend \
  --metric WorkingSetBytes \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-01T23:59:59Z
```

**Solutions**:
- Increase memory limit in `azure-container-app.yaml`
- Optimize model loading (lazy load, shared memory)
- Implement session cleanup more aggressively

### Issue: Slow Response Times

**Investigation**:
```kusto
// Find slowest endpoints
requests
| where timestamp > ago(1h)
| summarize avg(duration), percentile(duration, 95) by name
| order by percentile_duration_95 desc
```

**Solutions**:
- Scale up replicas in Azure Container Apps
- Optimize inpainting service (reduce model size, use GPU)
- Add caching for frequently accessed resources

### Issue: Web Vitals Degradation

**Investigation**:
- Check Vercel Analytics for specific metrics
- Use Chrome DevTools Lighthouse audit
- Check bundle size: `npm run build:analyze`

**Solutions**:
- Optimize images (lazy loading, compression)
- Reduce JavaScript bundle size (code splitting)
- Enable CDN caching for static assets
- Optimize API response times

---

## Best Practices

### 1. Regular Monitoring Schedule

- **Daily**: Check error rates and response times
- **Weekly**: Review Web Vitals and user engagement
- **Monthly**: Analyze trends and capacity planning

### 2. Alert Fatigue Prevention

- Set appropriate thresholds (not too sensitive)
- Use severity levels (critical, warning, info)
- Implement alert suppression during maintenance
- Group related alerts

### 3. Log Retention

- **Azure Monitor**: Default 90 days, configure longer retention if needed
- **Vercel**: Depends on plan (Hobby: 1 day, Pro: 30 days)
- Export critical logs to long-term storage (Azure Blob Storage)

### 4. Cost Optimization

- Use log sampling in production (10% sampling configured)
- Set appropriate retention periods
- Use metric aggregation to reduce data points
- Monitor Application Insights costs in Azure Cost Management

### 5. Security

- Restrict dashboard access using Azure RBAC
- Don't log sensitive data (PII, secrets)
- Use secure channels for alert notifications
- Regularly review access logs

---

## Additional Resources

- [Azure Monitor Documentation](https://docs.microsoft.com/en-us/azure/azure-monitor/)
- [Application Insights Overview](https://docs.microsoft.com/en-us/azure/azure-monitor/app/app-insights-overview)
- [Vercel Analytics Documentation](https://vercel.com/docs/analytics)
- [Web Vitals Guide](https://web.dev/vitals/)
- [Prometheus Metrics Best Practices](https://prometheus.io/docs/practices/naming/)

---

## Summary

This monitoring setup provides:

✅ **Backend Monitoring**: Azure Monitor with custom metrics and logs  
✅ **Frontend Monitoring**: Vercel Analytics with Web Vitals tracking  
✅ **Alerting**: Automated alerts for errors, slow responses, and resource issues  
✅ **Dashboards**: Visual monitoring of key performance indicators  
✅ **Troubleshooting**: Guides for common issues and investigation queries  

For questions or issues, refer to the troubleshooting section or contact the DevOps team.
