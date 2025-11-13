# Azure Monitor Integration Setup

This document explains how to set up and use Azure Monitor integration for the ScanScribe backend.

## Overview

The Azure Monitor integration provides:
- **Distributed Tracing**: Track requests across services using OpenCensus
- **Custom Metrics**: Monitor inpainting duration and export file sizes
- **Structured Logging**: Send logs to Azure Application Insights

## Installation

The Azure Monitor integration is optional. To enable it, install the required packages:

```bash
pip install opencensus-ext-azure==1.1.13 opencensus-ext-requests==0.8.0 opencensus-ext-logging==0.1.1
```

Or install from requirements.txt:

```bash
pip install -r backend/requirements.txt
```

## Configuration

### 1. Get Azure Application Insights Instrumentation Key

1. Create an Azure Application Insights resource in the Azure Portal
2. Copy the Instrumentation Key from the Overview page

### 2. Set Environment Variable

Set the `APPINSIGHTS_INSTRUMENTATION_KEY` environment variable:

**Linux/Mac:**
```bash
export APPINSIGHTS_INSTRUMENTATION_KEY="your-instrumentation-key-here"
```

**Windows (PowerShell):**
```powershell
$env:APPINSIGHTS_INSTRUMENTATION_KEY="your-instrumentation-key-here"
```

**Docker:**
```yaml
environment:
  - APPINSIGHTS_INSTRUMENTATION_KEY=your-instrumentation-key-here
```

### 3. Start the Application

The monitoring integration is automatically initialized during application startup:

```bash
python backend/start.py
```

You should see log messages indicating the monitoring setup:

```
INFO: Initializing Azure Monitor integration...
INFO: ✓ Trace exporter configured
INFO: ✓ Metrics exporter configured with custom measures
INFO: ✓ Azure log handler configured
INFO: Azure Monitor integration successfully configured
INFO: ✓ Azure Monitor integration enabled
```

## Custom Metrics

The integration tracks two custom metrics:

### 1. Inpainting Duration

**Metric Name:** `scanscribe/inpainting_duration`  
**Type:** Distribution (histogram)  
**Unit:** seconds  
**Buckets:** 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0

Automatically recorded when inpainting operations complete.

### 2. Export Size

**Metric Name:** `scanscribe/export_size`  
**Type:** Distribution (histogram)  
**Unit:** bytes  
**Buckets:** 100KB, 500KB, 1MB, 5MB, 10MB, 50MB, 100MB

Automatically recorded when PDF exports are generated.

## Viewing Metrics in Azure Portal

1. Navigate to your Application Insights resource
2. Go to **Metrics** in the left menu
3. Select the custom metrics:
   - `scanscribe/inpainting_duration`
   - `scanscribe/export_size`
4. Create charts and dashboards to visualize the data

## Distributed Tracing

The integration automatically traces:
- HTTP requests (via opencensus-ext-requests)
- Custom spans can be added using the tracer

Example of adding custom spans:

```python
from app.utils.monitoring import get_tracer

tracer = get_tracer()
if tracer:
    with tracer.span(name="custom_operation"):
        # Your code here
        pass
```

## Logging

All application logs are automatically sent to Azure Application Insights when monitoring is enabled. You can view them in:

1. Azure Portal → Application Insights → Logs
2. Query using Kusto Query Language (KQL):

```kql
traces
| where timestamp > ago(1h)
| where message contains "inpainting"
| order by timestamp desc
```

## Sampling

To reduce costs and data volume:
- **Trace Sampling:** 10% of requests are traced (configurable in `monitoring.py`)
- **Log Sampling:** Configured via `LOG_LEVEL` environment variable

## Disabling Monitoring

To disable Azure Monitor integration:
1. Remove or unset the `APPINSIGHTS_INSTRUMENTATION_KEY` environment variable
2. The application will run normally without monitoring

The application logs will show:
```
WARNING: Azure Monitor not configured: APPINSIGHTS_INSTRUMENTATION_KEY not set. Monitoring features will be disabled.
INFO: Azure Monitor integration disabled (no instrumentation key)
```

## Troubleshooting

### Monitoring Not Working

1. **Check the instrumentation key:**
   ```bash
   echo $APPINSIGHTS_INSTRUMENTATION_KEY
   ```

2. **Check the logs for errors:**
   Look for error messages during startup related to Azure Monitor

3. **Verify packages are installed:**
   ```bash
   pip list | grep opencensus
   ```

### No Metrics Appearing

- Metrics may take 1-2 minutes to appear in Azure Portal
- Check that operations are actually being performed (inpainting, exports)
- Verify the Application Insights resource is in the same region

### High Costs

- Adjust trace sampling rate in `backend/app/utils/monitoring.py`
- Reduce log level to WARNING or ERROR in production
- Use Azure Monitor pricing calculator to estimate costs

## Performance Impact

The Azure Monitor integration has minimal performance impact:
- Trace sampling (10%) reduces overhead
- Metrics are recorded asynchronously
- Logs are buffered and sent in batches

## Security Considerations

- **Never commit instrumentation keys to source control**
- Use Azure Key Vault for production deployments
- Rotate instrumentation keys periodically
- Use separate Application Insights resources for dev/staging/prod

## References

- [Azure Application Insights Documentation](https://docs.microsoft.com/en-us/azure/azure-monitor/app/app-insights-overview)
- [OpenCensus Python Documentation](https://opencensus.io/quickstart/python/)
- [OpenCensus Azure Exporter](https://github.com/census-instrumentation/opencensus-python/tree/master/contrib/opencensus-ext-azure)
