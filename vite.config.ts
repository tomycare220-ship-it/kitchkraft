import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['three'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      // Split heavy vendor libraries into their own long-cacheable chunks so most
      // routes only download what they actually need (Three.js/3D only loads on the
      // showroom & welcome intro; jspdf only on document views; firebase on auth).
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            const norm = id.replace(/\\/g, '/');
            if (norm.includes('/three/') || norm.includes('@types/three')) return 'vendor-three';
            if (
              norm.includes('@google/genai') ||
              norm.includes('google-maps') ||
              norm.includes('react-google-maps')
            ) {
              return 'vendor-maps-ai';
            }
            if (norm.includes('jspdf')) return 'vendor-pdf';
            if (norm.includes('qrcode')) return 'vendor-qr';
            if (norm.includes('firebase') || norm.includes('@firebase')) return 'vendor-firebase';
            if (norm.includes('lucide-react')) return 'vendor-icons';
            if (norm.includes('framer-motion') || norm.includes('/motion/')) return 'vendor-motion';
            if (norm.includes('react-dom') || norm.includes('/react/') || norm.includes('scheduler')) {
              return 'vendor-react';
            }
            return 'vendor';
          },
        },
      },
      chunkSizeWarningLimit: 900,
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
