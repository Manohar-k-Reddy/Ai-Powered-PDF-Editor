import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { visualizer } from 'rollup-plugin-visualizer'
import viteCompression from 'vite-plugin-compression'
import Sitemap from 'vite-plugin-sitemap'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, process.cwd(), '')
  
  return {
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
  plugins: [
    react(),
    
    // Sitemap generation for SEO
    Sitemap({
      hostname: 'https://scanscribe.vercel.app',
      dynamicRoutes: ['/', '/editor'],
      generateRobotsTxt: true,
      robots: [
        { userAgent: '*', allow: '/' }
      ],
    }),
    
    // PWA plugin with service worker and manifest
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['vite.svg'],
      manifest: {
        name: 'ScanScribe',
        short_name: 'ScanScribe',
        description: 'AI-powered document editing application',
        theme_color: '#ffffff',
        icons: [
          {
            src: 'vite.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    }),
    
    // Gzip compression
    viteCompression({
      verbose: true,
      disable: false,
      threshold: 10240,
      algorithm: 'gzip',
      ext: '.gz'
    }),
    
    // Brotli compression
    viteCompression({
      verbose: true,
      disable: false,
      threshold: 10240,
      algorithm: 'brotliCompress',
      ext: '.br'
    }),
    
    // Bundle analyzer (only when ANALYZE=true)
    ...(process.env.ANALYZE === 'true' ? [
      visualizer({
        open: true,
        gzipSize: true,
        brotliSize: true,
        filename: 'dist/stats.html'
      })
    ] : [])
  ],
  
  server: {
    port: 5173,
    host: true, // Allow external access
    allowedHosts: ['localhost', '127.0.0.1', '.ngrok-free.app', '.ngrok.io'],
    proxy: {
      '/api': {
        // Proxy to backend - works for both development (local) and staging (Azure)
        // In staging mode, this bypasses CORS by proxying through Vite dev server
        target: env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
        secure: true, // Allow HTTPS targets (Azure)
        rewrite: (path) => path, // Keep /api prefix
        timeout: 120000, // 120 seconds for large file uploads
        proxyTimeout: 120000,
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.log('[Proxy Error]', err);
          });
          proxy.on('proxyReq', (proxyReq, req, _res) => {
            console.log('[Proxy Request]', req.method, req.url, '→', env.VITE_API_URL || 'localhost:8000', proxyReq.path);
          });
          proxy.on('proxyRes', (proxyRes, req, _res) => {
            console.log('[Proxy Response]', req.url, '←', proxyRes.statusCode);
          });
        },
      },
      '/health': {
        // Proxy health endpoint for keep-alive service
        target: env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
        secure: true,
      },
    },
  },
  
  build: {
    // Terser minification with console removal
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true
      }
    },
    
    // Chunk size warning limit
    chunkSizeWarningLimit: 1000,
    
    // Rollup options for manual chunk splitting
    rollupOptions: {
      output: {
        manualChunks: {
          // React vendor chunk
          'react-vendor': ['react', 'react-dom'],
          
          // Konva vendor chunk
          'konva-vendor': ['konva', 'react-konva'],
          
          // Axios vendor chunk
          'axios-vendor': ['axios']
        }
      }
    }
  }
}})
