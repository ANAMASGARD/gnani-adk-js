import { describe, it, expect } from "vitest";
import { BaseLlm } from "@google/adk";
import { packageName } from "../../src/index.js";

describe("Project setup", () => {
  it("exports the package entry point", () => {
    expect(packageName).toBe("gnani-adk");
  });

  it("loads Google ADK", () => {
    expect(typeof BaseLlm).toBe("function");
  });
});
