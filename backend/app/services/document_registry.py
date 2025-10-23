import logging
from typing import Dict, Optional

logger = logging.getLogger(__name__)


class DocumentRegistry:
    """
    In-memory registry to map document IDs to session IDs.
    
    This allows serving pages and thumbnails using document_id without
    exposing session_id in URLs.
    
    Implemented as a singleton to ensure a single shared registry across the application.
    """
    
    _instance = None
    _registry: Dict[str, str] = {}
    
    def __new__(cls):
        """Ensure only one instance of DocumentRegistry exists (singleton pattern)."""
        if cls._instance is None:
            cls._instance = super(DocumentRegistry, cls).__new__(cls)
            logger.info("DocumentRegistry singleton instance created")
        return cls._instance
    
    def __init__(self):
        """Initialize the document registry (only runs once due to singleton)."""
        pass
    
    def register_document(self, document_id: str, session_id: str) -> None:
        """
        Register a document ID with its associated session ID.
        
        Args:
            document_id: UUID of the document
            session_id: UUID of the session
        """
        DocumentRegistry._registry[document_id] = session_id
        logger.debug(f"Registered document {document_id} -> session {session_id}")
    
    def get_session_id(self, document_id: str) -> Optional[str]:
        """
        Get the session ID associated with a document ID.
        
        Args:
            document_id: UUID of the document
            
        Returns:
            Optional[str]: Session ID if found, None otherwise
        """
        return DocumentRegistry._registry.get(document_id)
    
    def unregister_document(self, document_id: str) -> None:
        """
        Remove a document from the registry.
        
        Args:
            document_id: UUID of the document to remove
        """
        if document_id in DocumentRegistry._registry:
            del DocumentRegistry._registry[document_id]
            logger.debug(f"Unregistered document {document_id}")
    
    def clear_session_documents(self, session_id: str) -> int:
        """
        Remove all documents associated with a session.
        
        Args:
            session_id: UUID of the session
            
        Returns:
            int: Number of documents removed
        """
        documents_to_remove = [
            doc_id for doc_id, sess_id in DocumentRegistry._registry.items()
            if sess_id == session_id
        ]
        
        for doc_id in documents_to_remove:
            del DocumentRegistry._registry[doc_id]
        
        if documents_to_remove:
            logger.debug(
                f"Cleared {len(documents_to_remove)} documents for session {session_id}"
            )
        
        return len(documents_to_remove)
