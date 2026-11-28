import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Pruebas de punta a punta contra Stellar testnet y el deploy real. No corren en
 * `npm test` ni en CI: firman y mueven USDC de testnet con las cuentas de prueba.
 *   npm run test:e2e
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["e2e/**/*.e2e.test.ts"],
    env: { NEXT_PUBLIC_SERVICES: "stellar" },
    testTimeout: 240_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
