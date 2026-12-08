import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port fixe : le backend autorise par défaut les origines Vite locales sur 5173.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
