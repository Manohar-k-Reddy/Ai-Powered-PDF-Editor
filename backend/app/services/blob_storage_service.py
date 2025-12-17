import os
import logging
from pathlib import Path
from typing import List, Optional
from azure.storage.blob import BlobServiceClient, BlobClient, ContainerClient
from azure.core.exceptions import ResourceNotFoundError, AzureError

logger = logging.getLogger(__name__)


def is_development_mode() -> bool:
    """Check if running in development mode (no Azure required)."""
    env = os.getenv('ENVIRONMENT', 'development').lower()
    return env == 'development'


class BlobStorageService:
    """
    Service for managing file storage in Azure Blob Storage.
    
    In development mode, uses local file system instead of Azure.
    In production/staging, uses Azure Blob Storage.
    
    Stores session files with the path format:
    sessions/{session_id}/{filename}
    """
    
    def __init__(self, test_mode: bool = False):
        """
        Initialize BlobStorageService with connection string from environment.
        
        Args:
            test_mode: If True, skip Azure connection (for testing)
        
        In development mode (ENVIRONMENT=development), uses local file storage.
        In production mode, requires AZURE_STORAGE_CONNECTION_STRING.
        """
        self.test_mode = test_mode
        self.dev_mode = is_development_mode() and not test_mode
        connection_string = os.getenv('AZURE_STORAGE_CONNECTION_STRING')
        
        # Development mode - use local file storage
        if self.dev_mode:
            self.blob_service_client = None
            self.container_name = 'sessions'
            # Use backend/tmp/sessions for local storage
            self._local_storage_path = Path(__file__).parent.parent.parent / 'tmp' / 'sessions'
            self._local_storage_path.mkdir(parents=True, exist_ok=True)
            logger.info(f"BlobStorageService initialized in DEVELOPMENT MODE (local storage: {self._local_storage_path})")
            return
        
        if not connection_string and not test_mode:
            raise ValueError(
                "AZURE_STORAGE_CONNECTION_STRING environment variable is not set. "
                "Set ENVIRONMENT=development to use local file storage instead."
            )
        
        if test_mode:
            # In test mode, use in-memory storage
            self.blob_service_client = None
            self.container_name = 'sessions'
            self._test_storage = {}  # In-memory storage for tests
            logger.info("BlobStorageService initialized in TEST MODE")
            return
        
        try:
            self.blob_service_client = BlobServiceClient.from_connection_string(
                connection_string
            )
            self.container_name = 'sessions'
            
            # Verify connection by checking if container exists
            self._ensure_container_exists()
            
            logger.info(
                f"BlobStorageService initialized successfully. "
                f"Container: {self.container_name}"
            )
        except Exception as e:
            logger.error(f"Failed to initialize BlobStorageService: {e}")
            raise
    
    def _ensure_container_exists(self) -> None:
        """
        Ensure the sessions container exists.
        
        Note: The container should already exist in Azure Portal.
        This method verifies connectivity and container existence.
        """
        try:
            container_client = self.blob_service_client.get_container_client(
                self.container_name
            )
            # Check if container exists by getting properties
            container_client.get_container_properties()
            logger.debug(f"Container '{self.container_name}' exists and is accessible")
        except ResourceNotFoundError:
            logger.error(
                f"Container '{self.container_name}' does not exist. "
                f"Please create it in Azure Portal."
            )
            raise
        except AzureError as e:
            logger.error(f"Failed to access container '{self.container_name}': {e}")
            raise

    def upload_file(
        self, 
        session_id: str, 
        filename: str, 
        data: bytes
    ) -> str:
        """
        Upload a file to blob storage (or local storage in dev mode).
        
        Args:
            session_id: Session UUID
            filename: Name of the file
            data: File content as bytes
            
        Returns:
            str: Blob path in format 'sessions/{session_id}/{filename}'
            
        Raises:
            AzureError: If upload fails due to connection or storage issues
        """
        blob_path = f"sessions/{session_id}/{filename}"
        
        if self.test_mode:
            # Store in memory for tests
            self._test_storage[blob_path] = data
            logger.debug(f"[TEST MODE] Uploaded file: {blob_path} ({len(data)} bytes)")
            return blob_path
        
        if self.dev_mode:
            # Store in local file system for development
            file_path = self._local_storage_path / session_id / filename
            file_path.parent.mkdir(parents=True, exist_ok=True)
            file_path.write_bytes(data)
            logger.debug(f"[DEV MODE] Uploaded file: {file_path} ({len(data)} bytes)")
            return blob_path
        
        try:
            blob_client = self.blob_service_client.get_blob_client(
                container=self.container_name,
                blob=blob_path
            )
            
            # Upload with overwrite enabled
            blob_client.upload_blob(data, overwrite=True)
            
            logger.debug(
                f"Uploaded file to blob storage: {blob_path} "
                f"({len(data)} bytes)"
            )
            
            return blob_path
            
        except AzureError as e:
            logger.error(f"Failed to upload file to {blob_path}: {e}")
            raise
        except Exception as e:
            logger.error(f"Unexpected error uploading file to {blob_path}: {e}")
            raise
    
    def download_file(
        self, 
        session_id: str, 
        filename: str
    ) -> bytes:
        """
        Download a file from blob storage (or local storage in dev mode).
        
        Args:
            session_id: Session UUID
            filename: Name of the file
            
        Returns:
            bytes: File content
            
        Raises:
            ResourceNotFoundError: If the blob does not exist
            AzureError: If download fails due to connection or storage issues
        """
        blob_path = f"sessions/{session_id}/{filename}"
        
        if self.test_mode:
            # Retrieve from memory for tests
            if blob_path not in self._test_storage:
                raise ResourceNotFoundError(f"[TEST MODE] Blob not found: {blob_path}")
            data = self._test_storage[blob_path]
            logger.debug(f"[TEST MODE] Downloaded file: {blob_path} ({len(data)} bytes)")
            return data
        
        if self.dev_mode:
            # Retrieve from local file system for development
            file_path = self._local_storage_path / session_id / filename
            if not file_path.exists():
                raise ResourceNotFoundError(f"[DEV MODE] File not found: {file_path}")
            data = file_path.read_bytes()
            logger.debug(f"[DEV MODE] Downloaded file: {file_path} ({len(data)} bytes)")
            return data
        
        try:
            blob_client = self.blob_service_client.get_blob_client(
                container=self.container_name,
                blob=blob_path
            )
            
            # Download blob content
            download_stream = blob_client.download_blob()
            data = download_stream.readall()
            
            logger.debug(
                f"Downloaded file from blob storage: {blob_path} "
                f"({len(data)} bytes)"
            )
            
            return data
            
        except ResourceNotFoundError:
            logger.warning(f"Blob not found: {blob_path}")
            raise
        except AzureError as e:
            logger.error(f"Failed to download file from {blob_path}: {e}")
            raise
        except Exception as e:
            logger.error(f"Unexpected error downloading file from {blob_path}: {e}")
            raise
    
    def delete_session(self, session_id: str) -> int:
        """
        Delete all blobs for a session (or local files in dev mode).
        
        Args:
            session_id: Session UUID
            
        Returns:
            int: Number of blobs deleted
            
        Raises:
            AzureError: If deletion fails due to connection or storage issues
        """
        prefix = f"sessions/{session_id}/"
        deleted_count = 0
        
        if self.test_mode:
            # Delete from memory for tests
            keys_to_delete = [k for k in self._test_storage.keys() if k.startswith(prefix)]
            for key in keys_to_delete:
                del self._test_storage[key]
                deleted_count += 1
            logger.debug(f"[TEST MODE] Deleted session {session_id}: {deleted_count} blobs")
            return deleted_count
        
        if self.dev_mode:
            # Delete from local file system for development
            import shutil
            session_path = self._local_storage_path / session_id
            if session_path.exists():
                # Count files before deletion
                deleted_count = sum(1 for _ in session_path.rglob('*') if _.is_file())
                shutil.rmtree(session_path)
            logger.debug(f"[DEV MODE] Deleted session {session_id}: {deleted_count} files")
            return deleted_count
        
        try:
            container_client = self.blob_service_client.get_container_client(
                self.container_name
            )
            
            # List all blobs with the session prefix
            blobs = container_client.list_blobs(name_starts_with=prefix)
            
            # Delete each blob
            for blob in blobs:
                try:
                    blob_client = self.blob_service_client.get_blob_client(
                        container=self.container_name,
                        blob=blob.name
                    )
                    blob_client.delete_blob()
                    deleted_count += 1
                    logger.debug(f"Deleted blob: {blob.name}")
                except Exception as e:
                    logger.warning(f"Failed to delete blob {blob.name}: {e}")
                    # Continue deleting other blobs even if one fails
            
            logger.info(
                f"Deleted session {session_id}: {deleted_count} blobs removed"
            )
            
            return deleted_count
            
        except AzureError as e:
            logger.error(f"Failed to delete session {session_id}: {e}")
            raise
        except Exception as e:
            logger.error(f"Unexpected error deleting session {session_id}: {e}")
            raise
    
    def list_session_files(self, session_id: str) -> List[str]:
        """
        List all files in a session (or local files in dev mode).
        
        Args:
            session_id: Session UUID
            
        Returns:
            List[str]: List of filenames (without the session path prefix)
            
        Raises:
            AzureError: If listing fails due to connection or storage issues
        """
        prefix = f"sessions/{session_id}/"
        filenames = []
        
        if self.test_mode:
            # List from memory for tests
            for key in self._test_storage.keys():
                if key.startswith(prefix):
                    filename = key[len(prefix):]
                    if filename:
                        filenames.append(filename)
            logger.debug(f"[TEST MODE] Listed {len(filenames)} files for session {session_id}")
            return filenames
        
        if self.dev_mode:
            # List from local file system for development
            session_path = self._local_storage_path / session_id
            if session_path.exists():
                for file_path in session_path.rglob('*'):
                    if file_path.is_file():
                        # Get relative path from session directory
                        rel_path = file_path.relative_to(session_path)
                        filenames.append(str(rel_path).replace('\\', '/'))
            logger.debug(f"[DEV MODE] Listed {len(filenames)} files for session {session_id}")
            return filenames
        
        try:
            container_client = self.blob_service_client.get_container_client(
                self.container_name
            )
            
            # List all blobs with the session prefix
            blobs = container_client.list_blobs(name_starts_with=prefix)
            
            # Extract filenames (remove prefix)
            for blob in blobs:
                # Remove 'sessions/{session_id}/' prefix to get just the filename
                filename = blob.name[len(prefix):]
                if filename:  # Skip empty strings
                    filenames.append(filename)
            
            logger.debug(
                f"Listed {len(filenames)} files for session {session_id}"
            )
            
            return filenames
            
        except AzureError as e:
            logger.error(f"Failed to list files for session {session_id}: {e}")
            raise
        except Exception as e:
            logger.error(
                f"Unexpected error listing files for session {session_id}: {e}"
            )
            raise
