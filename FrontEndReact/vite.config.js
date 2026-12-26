import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // El backend solo acepta este puerto en desarrollo
  server: { port: 5173, strictPort: true }
});
