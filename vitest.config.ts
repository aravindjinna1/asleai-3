import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000
  },
  resolve: {
    alias: {
      "@/server": path.resolve(__dirname, "./server"),
      "@/client": path.resolve(__dirname, "./client"),
      "@/shared": path.resolve(__dirname, "./client/shared"),
      "@": path.resolve(__dirname, "./client")
    }
  }
});
