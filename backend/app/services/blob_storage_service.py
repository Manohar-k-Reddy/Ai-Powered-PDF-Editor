import os
import logging
from typing import List, Optional
from azure.storage.blob import BlobServiceClient, BlobClient, ContainerClient
from azure.core.exceptions import ResourceNotFoundError, AzureError

logger = logging.getLogger(__name__)


class BlobStorageService:
    """
    Service for managing file storage in Azure Blob Storage.
    
    Stores session files in the 'sessions' container with the path format:
    sessions/{session_id}/{filename}
    """
    
    def __init__(self):
        """
        Initialize BlobStorageService with connection string from environment.
        
        Raises:
            ValueError: If AZURE_STORAGE_CONNECTION_STRING is not set
        """
        connection_string = os.getenv('AZURE_STORAGE_CONNECTION_STRING')
        
        if not connection_string:
            raise ValueError(
                "AZURE_STORAGE_CONNECTION_STRING environment variable is not set"
            )
        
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
        Upload a file to blob storage.
        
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
        Download a file from blob storage.
        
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
        Delete all blobs for a session.
        
        Args:
            session_id: Session UUID
            
        Returns:
            int: Number of blobs deleted
            
        Raises:
            AzureError: If deletion fails due to connection or storage issues
        """
        prefix = f"sessions/{session_id}/"
        deleted_count = 0
        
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
        List all files in a session.
        
        Args:
            session_id: Session UUID
            
        Returns:
            List[str]: List of filenames (without the session path prefix)
            
        Raises:
            AzureError: If listing fails due to connection or storage issues
        """
        prefix = f"sessions/{session_id}/"
        filenames = []
        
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
