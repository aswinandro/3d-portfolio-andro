import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    // Pre-bundle the lazily imported hero scene deps so Vite doesn't re-optimize mid-session
    include: ["three", "@react-three/fiber", "@react-three/drei", "@react-three/postprocessing", "postprocessing", "three/examples/jsm/utils/SkeletonUtils.js"],
  },
});
