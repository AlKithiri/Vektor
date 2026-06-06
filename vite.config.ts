import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Vite is kept intentionally small: React handles JSX/fast refresh and the
// Tailwind plugin compiles the utility classes used throughout the dashboard.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
