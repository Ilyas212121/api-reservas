import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En desarrollo, las llamadas a la API se redirigen al servidor de Fastify.
const api = 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/auth': api, '/services': api, '/bookings': api, '/availability': api, '/docs': api },
  },
});
