import { describe, expect, it } from "vitest";
import { formatArs, formatUsdc, initials, shortAddress, shortHash, shortName } from "./format";

const person = { firstName: "Valentina", lastName: "Ríos" };

describe("format", () => {
  it("formatea USDC con coma decimal", () => {
    expect(formatUsdc(1.5)).toBe("1,50 USDC");
    expect(formatUsdc(1234.567)).toBe("1.234,57 USDC");
  });

  it("muestra el equivalente en pesos con punto de miles", () => {
    expect(formatArs(1.5)).toBe("$2.100");
  });

  it("abrevia nombres, direcciones y hashes", () => {
    expect(shortName(person)).toBe("Valentina R.");
    expect(initials(person)).toBe("VR");
    expect(shortAddress("GABCDEFGHIJKLMNOPQRSTUVWXYZ")).toBe("GABC…WXYZ");
    expect(shortHash("0123456789abcdef")).toBe("012345…abcdef");
  });
});
