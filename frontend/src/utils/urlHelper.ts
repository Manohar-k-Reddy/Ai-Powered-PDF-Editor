/**
 * Convert relative API URLs to absolute URLs
 * 
 * In development: Returns relative URLs to use the Vite proxy
 * In production: Prepends the Azure backend URL to make them absolute
 * 
 * This is necessary because the backend returns relative URLs like "/api/pages/..."
 * which would resolve to the Vercel domain in production. We need to prepend
 * the Azure backend URL to make them absolute in production.
 */
export function getAbsoluteApiUrl(relativeUrl: string): string {
  // If already absolute, return as-is
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) {
    return relativeUrl;
  }
  
  // In development, return relative URLs to use the proxy
  if (import.meta.env.DEV) {
    return relativeUrl;
  }
  
  // In production, get the Azure backend URL from environment
  // This should be set in vercel.json build.env
  const apiUrl = import.meta.env.VITE_API_URL || 'https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io';
  
  // Prepend the Azure backend URL
  return `${apiUrl}${relativeUrl}`;
}
