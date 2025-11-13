"""
Azure Monitor Integration for ScanScribe Backend.

This module configures OpenCensus for Azure Application Insights integration,
providing distributed tracing, custom metrics, and logging capabilities.
"""

import logging
import os
from typing import Optional

from opencensus.ext.azure import metrics_exporter
from opencensus.ext.azure.log_exporter import AzureLogHandler
from opencensus.ext.azure.trace_exporter import AzureExporter
from opencensus.stats import aggregation as aggregation_module
from opencensus.stats import measure as measure_module
from opencensus.stats import stats as stats_module
from opencensus.stats import view as view_module
from opencensus.tags import tag_map as tag_map_module
from opencensus.trace import config_integration
from opencensus.trace.samplers import ProbabilitySampler
from opencensus.trace.tracer import Tracer

logger = logging.getLogger(__name__)

# Global stats recorder
stats = stats_module.stats
view_manager = stats.view_manager
stats_recorder = stats.stats_recorder

# Custom measures for ScanScribe metrics
inpainting_duration_measure = measure_module.MeasureFloat(
    "scanscribe/inpainting_duration",
    "Duration of inpainting operations in seconds",
    "s"
)

export_size_measure = measure_module.MeasureInt(
    "scanscribe/export_size",
    "Size of exported PDF files in bytes",
    "bytes"
)

# Global tracer instance
_tracer: Optional[Tracer] = None


def setup_monitoring(instrumentation_key: Optional[str] = None) -> bool:
    """
    Set up Azure Monitor integration with OpenCensus.
    
    This function configures:
    - Distributed tracing with Azure Application Insights
    - Custom metrics for inpainting duration and export size
    - Structured logging to Azure
    
    Args:
        instrumentation_key: Azure Application Insights instrumentation key.
                           If not provided, will try to read from APPINSIGHTS_INSTRUMENTATION_KEY env var.
    
    Returns:
        bool: True if monitoring was successfully configured, False otherwise.
    """
    global _tracer
    
    # Get instrumentation key from parameter or environment
    if instrumentation_key is None:
        instrumentation_key = os.getenv("APPINSIGHTS_INSTRUMENTATION_KEY")
    
    if not instrumentation_key:
        logger.warning(
            "Azure Monitor not configured: APPINSIGHTS_INSTRUMENTATION_KEY not set. "
            "Monitoring features will be disabled."
        )
        return False
    
    try:
        logger.info("Configuring Azure Monitor integration...")
        
        # Configure trace exporter
        trace_exporter = AzureExporter(
            connection_string=f"InstrumentationKey={instrumentation_key}"
        )
        
        # Create tracer with sampling (10% of requests)
        _tracer = Tracer(
            exporter=trace_exporter,
            sampler=ProbabilitySampler(rate=0.1)
        )
        
        # Integrate with requests library for automatic HTTP tracing
        config_integration.trace_integrations(['requests'])
        
        logger.info("✓ Trace exporter configured")
        
        # Configure metrics exporter
        metrics_exp = metrics_exporter.new_metrics_exporter(
            connection_string=f"InstrumentationKey={instrumentation_key}"
        )
        
        # Create views for custom metrics
        
        # Inpainting duration view with distribution aggregation
        inpainting_duration_view = view_module.View(
            name="scanscribe/inpainting_duration_view",
            description="Distribution of inpainting operation durations",
            columns=[],
            measure=inpainting_duration_measure,
            aggregation=aggregation_module.DistributionAggregation(
                boundaries=[0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0]
            )
        )
        
        # Export size view with distribution aggregation
        export_size_view = view_module.View(
            name="scanscribe/export_size_view",
            description="Distribution of exported PDF file sizes",
            columns=[],
            measure=export_size_measure,
            aggregation=aggregation_module.DistributionAggregation(
                boundaries=[
                    100_000,      # 100 KB
                    500_000,      # 500 KB
                    1_000_000,    # 1 MB
                    5_000_000,    # 5 MB
                    10_000_000,   # 10 MB
                    50_000_000,   # 50 MB
                    100_000_000   # 100 MB
                ]
            )
        )
        
        # Register views
        view_manager.register_view(inpainting_duration_view)
        view_manager.register_view(export_size_view)
        
        # Register exporter
        view_manager.register_exporter(metrics_exp)
        
        logger.info("✓ Metrics exporter configured with custom measures")
        
        # Configure logging handler
        azure_log_handler = AzureLogHandler(
            connection_string=f"InstrumentationKey={instrumentation_key}"
        )
        
        # Add Azure handler to root logger
        root_logger = logging.getLogger()
        root_logger.addHandler(azure_log_handler)
        
        logger.info("✓ Azure log handler configured")
        
        logger.info("Azure Monitor integration successfully configured")
        return True
        
    except Exception as e:
        logger.error(f"Failed to configure Azure Monitor: {e}", exc_info=True)
        return False


def get_tracer() -> Optional[Tracer]:
    """
    Get the global OpenCensus tracer instance.
    
    Returns:
        Tracer instance if monitoring is configured, None otherwise.
    """
    return _tracer


def record_inpainting_duration(duration_seconds: float):
    """
    Record an inpainting operation duration metric.
    
    Args:
        duration_seconds: Duration of the inpainting operation in seconds.
    """
    try:
        mmap = stats_recorder.new_measurement_map()
        tmap = tag_map_module.TagMap()
        
        mmap.measure_float_put(inpainting_duration_measure, duration_seconds)
        mmap.record(tmap)
        
        logger.debug(f"Recorded inpainting duration: {duration_seconds:.3f}s")
    except Exception as e:
        logger.error(f"Failed to record inpainting duration metric: {e}")


def record_export_size(size_bytes: int):
    """
    Record an exported PDF file size metric.
    
    Args:
        size_bytes: Size of the exported PDF in bytes.
    """
    try:
        mmap = stats_recorder.new_measurement_map()
        tmap = tag_map_module.TagMap()
        
        mmap.measure_int_put(export_size_measure, size_bytes)
        mmap.record(tmap)
        
        logger.debug(f"Recorded export size: {size_bytes} bytes")
    except Exception as e:
        logger.error(f"Failed to record export size metric: {e}")
