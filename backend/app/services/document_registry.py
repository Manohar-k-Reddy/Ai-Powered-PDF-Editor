import logging
import json
import os
from pathlib import Path
from typing import Optional
from app.services.blob_storage_service import BlobStorageService, is_development_mode
from azure.core.exceptions import ResourceNotFoundError

logger = logging.getLogger(__name__)


class DocumentRegistry:
    """
    Registry to map document IDs to session IDs.
    
    In development mode: Uses local file storage
    In production mode: Uses Azure Blob Storage
    
    This allows serving pages and thumbnails using document_id without
    exposing session_id in URLs.
    
    Implemented as a singleton to ensure a single shared registry across the application.
    """
    
    _instance = None
    
    def __new__(cls):
        """Ensure only one instance of DocumentRegistry exists (singleton pattern)."""
        if cls._instance is None:
            cls._instance = super(DocumentRegistry, cls).__new__(cls)
            logger.info("DocumentRegistry singleton instance created")
        return cls._instance
    
    def __init__(self):
        """Initialize the document registry with appropriate backend."""
        if not hasattr(self, '_initialized'):
            self.dev_mode = is_development_mode()
            self.blob_storage = BlobStorageService()
            
            if self.dev_mode:
                # Use local file storage for registry
                self._local_registry_path = Path(__file__).parent.parent.parent / 'tmp' / 'registry'
                self._local_registry_path.mkdir(parents=True, exist_ok=True)
                logger.info(f"DocumentRegistry initialized in DEVELOPMENT MODE (local storage: {self._local_registry_path})")
            else:
                logger.info("DocumentRegistry initialized with blob storage backend")
            
            self._initialized = True
    
    def register_document(self, document_id: str, session_id: str) -> None:
        """
        Register a document ID with its associated session ID.
        
        Args:
            document_id: UUID of the document
            session_id: UUID of the session
        """
        try:
            mapping_data = json.dumps({"session_id": session_id}).encode('utf-8')
            
            if self.dev_mode:
                # Store in local file system
                file_path = self._local_registry_path / f"{document_id}.json"
                file_path.write_bytes(mapping_data)
                logger.debug(f"[DEV MODE] Registered document {document_id} -> session {session_id}")
            else:
                # Store in blob storage
                blob_path = f"registry/{document_id}.json"
                self.blob_storage.blob_service_client.get_blob_client(
                    container=self.blob_storage.container_name,
                    blob=blob_path
                ).upload_blob(mapping_data, overwrite=True)
                logger.debug(f"Registered document {document_id} -> session {session_id}")
        except Exception as e:
            logger.error(f"Failed to register document {document_id}: {e}")
            raise
    
    def get_session_id(self, document_id: str) -> Optional[str]:
        """
        Get the session ID associated with a document ID.
        
        Args:
            document_id: UUID of the document
            
        Returns:
            Optional[str]: Session ID if found, None otherwise
        """
        try:
            if self.dev_mode:
                # Read from local file system
                file_path = self._local_registry_path / f"{document_id}.json"
                if not file_path.exists():
                    logger.warning(f"[DEV MODE] Document {document_id} not found in registry")
                    return None
                data = file_path.read_bytes()
                mapping = json.loads(data.decode('utf-8'))
                session_id = mapping.get("session_id")
                logger.debug(f"[DEV MODE] Retrieved session_id {session_id} for document {document_id}")
                return session_id
            else:
                # Read from blob storage
                blob_path = f"registry/{document_id}.json"
                blob_client = self.blob_storage.blob_service_client.get_blob_client(
                    container=self.blob_storage.container_name,
                    blob=blob_path
                )
                data = blob_client.download_blob().readall()
                mapping = json.loads(data.decode('utf-8'))
                session_id = mapping.get("session_id")
                logger.debug(f"Retrieved session_id {session_id} for document {document_id}")
                return session_id
            
        except ResourceNotFoundError:
            logger.warning(f"Document {document_id} not found in registry")
            return None
        except Exception as e:
            logger.error(f"Error retrieving session_id for document {document_id}: {e}")
            return None
    
    def unregister_document(self, document_id: str) -> None:
        """
        Remove a document from the registry.
        
        Args:
            document_id: UUID of the document to remove
        """
        try:
            if self.dev_mode:
                # Delete from local file system
                file_path = self._local_registry_path / f"{document_id}.json"
                if file_path.exists():
                    file_path.unlink()
                logger.debug(f"[DEV MODE] Unregistered document {document_id}")
            else:
                # Delete from blob storage
                blob_path = f"registry/{document_id}.json"
                blob_client = self.blob_storage.blob_service_client.get_blob_client(
                    container=self.blob_storage.container_name,
                    blob=blob_path
                )
                blob_client.delete_blob()
                logger.debug(f"Unregistered document {document_id}")
        except ResourceNotFoundError:
            logger.debug(f"Document {document_id} not found in registry (already removed)")
        except Exception as e:
            logger.error(f"Error unregistering document {document_id}: {e}")
    
    def clear_session_documents(self, session_id: str) -> int:
        """
        Remove all documents associated with a session.
        
        Args:
            session_id: UUID of the session
            
        Returns:
            int: Number of documents removed
        """
        try:
            documents_removed = 0
            
            if self.dev_mode:
                # Scan local registry files
                for file_path in self._local_registry_path.glob("*.json"):
                    try:
                        data = file_path.read_bytes()
                        mapping = json.loads(data.decode('utf-8'))
                        if mapping.get("session_id") == session_id:
                            file_path.unlink()
                            documents_removed += 1
                    except Exception as e:
                        logger.warning(f"[DEV MODE] Error processing registry file {file_path}: {e}")
                
                if documents_removed > 0:
                    logger.debug(f"[DEV MODE] Cleared {documents_removed} documents for session {session_id}")
            else:
                # List all registry blobs
                container_client = self.blob_storage.blob_service_client.get_container_client(
                    self.blob_storage.container_name
                )
                blobs = container_client.list_blobs(name_starts_with="registry/")
                
                for blob in blobs:
                    try:
                        blob_client = self.blob_storage.blob_service_client.get_blob_client(
                            container=self.blob_storage.container_name,
                            blob=blob.name
                        )
                        data = blob_client.download_blob().readall()
                        mapping = json.loads(data.decode('utf-8'))
                        
                        if mapping.get("session_id") == session_id:
                            blob_client.delete_blob()
                            documents_removed += 1
                    except Exception as e:
                        logger.warning(f"Error processing registry blob {blob.name}: {e}")
                
                if documents_removed > 0:
                    logger.debug(f"Cleared {documents_removed} documents for session {session_id}")
            
            return documents_removed
            
        except Exception as e:
            logger.error(f"Error clearing documents for session {session_id}: {e}")
            return 0
