// API request and response types

export interface PageInfo {
  page_number: number;
  image_url: string;
  thumbnail_url: string;
  width: number;
  height: number;
  is_scanned?: boolean;
}

export interface UploadResponse {
  session_id: string;
  document_id: string;
  pages: PageInfo[];
}

export interface InpaintRequest {
  document_id: string;
  page_number: number;
  mask_data: string; // base64 encoded
}

export interface InpaintResponse {
  inpainted_image_url: string;
  processing_time: number;
}

export interface ExportPageData {
  page_number: number;
  image_data: string; // base64 encoded
}

export interface ExportRequest {
  document_id: string;
  pages: ExportPageData[];
  compress?: boolean;
}

export interface SessionDeleteResponse {
  deleted: boolean;
  files_removed: number;
}

export interface ErrorResponse {
  error: string;
  message: string;
  details?: Record<string, any>;
  timestamp: string;
}
