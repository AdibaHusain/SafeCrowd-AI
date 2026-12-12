import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server on http://localhost:5173. The backend (port 5000) allows CORS, so no proxy is needed.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
