import { Helmet } from 'react-helmet-async';

interface SEOProps {
  title?: string;
  description?: string;
  canonicalUrl?: string;
  ogImage?: string;
}

const SEO_DEFAULTS = {
  title: 'ScanScribe: Free AI Editor for Scanned Documents - Remove Handwriting',
  description: 'ScanScribe is a free online AI tool that erases unwanted text from scanned documents and images while preserving the original layout. Remove watermarks, add realistic handwriting, no watermark on exports, no sign-up required.',
  canonicalUrl: 'https://scanscribe.app',
  ogImage: 'https://scanscribe.app/og-image.png',
  siteName: 'ScanScribe',
};

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ScanScribe',
  applicationCategory: 'ProductivityApplication',
  operatingSystem: 'Web',
  offers: {
    '@type': 'Offer',
    price: '0.00',
    priceCurrency: 'USD',
  },
  featureList: [
    'AI Content Removal',
    'Handwriting Removal',
    'Watermark Removal',
    'Realistic Handwriting Addition',
    'Auto Color Matching',
    'Scanned Document Editing',
    'No Watermark Exports',
    'Free PDF Editor',
  ],
  description: SEO_DEFAULTS.description,
  url: SEO_DEFAULTS.canonicalUrl,
};

const SEO = ({
  title = SEO_DEFAULTS.title,
  description = SEO_DEFAULTS.description,
  canonicalUrl = SEO_DEFAULTS.canonicalUrl,
  ogImage = SEO_DEFAULTS.ogImage,
}: SEOProps) => {
  return (
    <Helmet>
      {/* Primary Meta Tags */}
      <title>{title}</title>
      <meta name="title" content={title} />
      <meta name="description" content={description} />
      <link rel="canonical" href={canonicalUrl} />

      {/* Open Graph / Facebook */}
      <meta property="og:type" content="website" />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:site_name" content={SEO_DEFAULTS.siteName} />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:url" content={canonicalUrl} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />

      {/* Additional SEO Meta Tags */}
      <meta name="robots" content="index, follow" />
      <meta name="language" content="English" />
      <meta name="author" content="ScanScribe" />
      <meta name="keywords" content="remove text from scanned pdf, edit scanned document, remove handwriting, remove watermark from pdf, AI content removal, document editor, free pdf editor, no watermark, add handwriting to pdf, realistic handwriting generator, delete text from image, erase signature from document" />

      {/* Structured Data (JSON-LD) */}
      <script type="application/ld+json">
        {JSON.stringify(structuredData)}
      </script>
    </Helmet>
  );
};

export default SEO;
