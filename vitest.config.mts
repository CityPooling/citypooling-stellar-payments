import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // La app es live por defecto; los tests corren contra el mock en memoria y
    // los de la capa Stellar inyectan su propio runtime.
    env: { NEXT_PUBLIC_SERVICES: "mock" },
  },
});
