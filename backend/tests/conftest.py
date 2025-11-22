"""
Pytest configuration for E2E tests.

This file sets up the test environment to use in-memory storage
instead of requiring Azure credentials.
"""

import os

# Set environment variable to enable test mode BEFORE importing app modules
os.environ['TESTING'] = 'true'
