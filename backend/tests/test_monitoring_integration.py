"""
Integration tests for Azure Monitor integration.

Tests the monitoring setup, custom metrics recording, and OpenCensus integration.

Requirements tested:
- 8.5: Monitoring and metrics collection
"""

import pytest
from unittest.mock import patch, MagicMock
from app.utils.monitoring import (
    setup_monitoring,
    record_inpainting_duration,
    record_export_size,
    get_tracer
)


class TestMonitoringSetup:
    """Tests for Azure Monitor setup."""
    
    def test_setup_monitoring_without_key_returns_false(self):
        """Test that setup_monitoring returns False when no instrumentation key is provided."""
        # Clear environment variable if it exists
        with patch.dict('os.environ', {}, clear=True):
            result = setup_monitoring()
            assert result is False
    
    def test_setup_monitoring_with_key_returns_true(self):
        """Test that setup_monitoring returns True when instrumentation key is provided."""
        # Mock the OpenCensus components to avoid actual Azure connection
        with patch('app.utils.monitoring.AzureExporter'), \
             patch('app.utils.monitoring.Tracer'), \
             patch('app.utils.monitoring.metrics_exporter.new_metrics_exporter'), \
             patch('app.utils.monitoring.view_manager.register_view'), \
             patch('app.utils.monitoring.view_manager.register_exporter'), \
             patch('app.utils.monitoring.AzureLogHandler'), \
             patch('app.utils.monitoring.config_integration.trace_integrations'):
            
            result = setup_monitoring(instrumentation_key="test-key-12345")
            assert result is True
    
    def test_setup_monitoring_with_env_var(self):
        """Test that setup_monitoring reads from APPINSIGHTS_INSTRUMENTATION_KEY env var."""
        with patch.dict('os.environ', {'APPINSIGHTS_INSTRUMENTATION_KEY': 'env-test-key'}), \
             patch('app.utils.monitoring.AzureExporter'), \
             patch('app.utils.monitoring.Tracer'), \
             patch('app.utils.monitoring.metrics_exporter.new_metrics_exporter'), \
             patch('app.utils.monitoring.view_manager.register_view'), \
             patch('app.utils.monitoring.view_manager.register_exporter'), \
             patch('app.utils.monitoring.AzureLogHandler'), \
             patch('app.utils.monitoring.config_integration.trace_integrations'):
            
            result = setup_monitoring()
            assert result is True
    
    def test_setup_monitoring_handles_exceptions(self):
        """Test that setup_monitoring handles exceptions gracefully."""
        # Mock AzureExporter to raise an exception
        with patch('app.utils.monitoring.AzureExporter', side_effect=Exception("Connection failed")):
            result = setup_monitoring(instrumentation_key="test-key")
            assert result is False
    
    def test_get_tracer_returns_none_when_not_configured(self):
        """Test that get_tracer returns None when monitoring is not configured."""
        # Reset the global tracer
        import app.utils.monitoring as monitoring_module
        monitoring_module._tracer = None
        
        tracer = get_tracer()
        assert tracer is None


class TestCustomMetrics:
    """Tests for custom metrics recording."""
    
    def test_record_inpainting_duration_does_not_raise(self):
        """Test that record_inpainting_duration doesn't raise exceptions."""
        # Should not raise even if monitoring is not configured
        try:
            record_inpainting_duration(2.5)
            record_inpainting_duration(10.0)
            record_inpainting_duration(0.5)
        except Exception as e:
            pytest.fail(f"record_inpainting_duration raised exception: {e}")
    
    def test_record_export_size_does_not_raise(self):
        """Test that record_export_size doesn't raise exceptions."""
        # Should not raise even if monitoring is not configured
        try:
            record_export_size(1024)
            record_export_size(5_000_000)
            record_export_size(100_000_000)
        except Exception as e:
            pytest.fail(f"record_export_size raised exception: {e}")
    
    def test_record_inpainting_duration_with_various_values(self):
        """Test recording inpainting duration with various values."""
        test_values = [0.1, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0, 60.0, 120.0]
        
        for value in test_values:
            try:
                record_inpainting_duration(value)
            except Exception as e:
                pytest.fail(f"Failed to record duration {value}: {e}")
    
    def test_record_export_size_with_various_values(self):
        """Test recording export size with various values."""
        test_values = [
            100_000,      # 100 KB
            500_000,      # 500 KB
            1_000_000,    # 1 MB
            5_000_000,    # 5 MB
            10_000_000,   # 10 MB
            50_000_000,   # 50 MB
            100_000_000   # 100 MB
        ]
        
        for value in test_values:
            try:
                record_export_size(value)
            except Exception as e:
                pytest.fail(f"Failed to record size {value}: {e}")
    
    def test_metrics_recording_handles_errors_gracefully(self):
        """Test that metrics recording handles errors without crashing."""
        # Mock stats_recorder to raise an exception
        with patch('app.utils.monitoring.stats_recorder.new_measurement_map', 
                   side_effect=Exception("Recording failed")):
            # Should not raise, just log the error
            try:
                record_inpainting_duration(5.0)
                record_export_size(1_000_000)
            except Exception as e:
                pytest.fail(f"Metrics recording should handle errors gracefully: {e}")


class TestMonitoringMeasures:
    """Tests for monitoring measures and views."""
    
    def test_inpainting_duration_measure_exists(self):
        """Test that inpainting_duration_measure is defined."""
        from app.utils.monitoring import inpainting_duration_measure
        
        assert inpainting_duration_measure is not None
        assert inpainting_duration_measure.name == "scanscribe/inpainting_duration"
        assert inpainting_duration_measure.unit == "s"
    
    def test_export_size_measure_exists(self):
        """Test that export_size_measure is defined."""
        from app.utils.monitoring import export_size_measure
        
        assert export_size_measure is not None
        assert export_size_measure.name == "scanscribe/export_size"
        assert export_size_measure.unit == "bytes"
    
    def test_measures_have_correct_types(self):
        """Test that measures have correct types."""
        from app.utils.monitoring import inpainting_duration_measure, export_size_measure
        from opencensus.stats import measure as measure_module
        
        # inpainting_duration should be MeasureFloat
        assert isinstance(inpainting_duration_measure, measure_module.MeasureFloat)
        
        # export_size should be MeasureInt
        assert isinstance(export_size_measure, measure_module.MeasureInt)


class TestMonitoringIntegration:
    """Integration tests for monitoring with services."""
    
    def test_monitoring_setup_in_lifespan(self):
        """Test that monitoring is initialized during app lifespan."""
        # This is tested implicitly when the app starts
        # We verify that setup_monitoring is called without errors
        with patch('app.utils.monitoring.AzureExporter'), \
             patch('app.utils.monitoring.Tracer'), \
             patch('app.utils.monitoring.metrics_exporter.new_metrics_exporter'), \
             patch('app.utils.monitoring.view_manager.register_view'), \
             patch('app.utils.monitoring.view_manager.register_exporter'), \
             patch('app.utils.monitoring.AzureLogHandler'), \
             patch('app.utils.monitoring.config_integration.trace_integrations'):
            
            # Simulate what happens in lifespan
            result = setup_monitoring(instrumentation_key="test-key")
            assert result is True
    
    def test_monitoring_disabled_without_key_does_not_break_app(self):
        """Test that app works normally when monitoring is disabled."""
        # Clear environment variable
        with patch.dict('os.environ', {}, clear=True):
            result = setup_monitoring()
            assert result is False
            
            # App should still work - metrics recording should be safe
            record_inpainting_duration(1.0)
            record_export_size(1000)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
