import { describe, it, expect } from "vitest";
import { AGENT_REGISTRY, AUDIT_PACKS } from "../agent-registry";

describe("AGENT_REGISTRY", () => {
  it("contains exactly 6 agents (excludes validator)", () => {
    expect(AGENT_REGISTRY).toHaveLength(6);
  });

  it("includes all expected agent IDs", () => {
    const ids = AGENT_REGISTRY.map((a) => a.id);
    expect(ids).toContain("static");
    expect(ids).toContain("semantic");
    expect(ids).toContain("injection");
    expect(ids).toContain("auth");
    expect(ids).toContain("crypto");
    expect(ids).toContain("data-leak");
  });

  it("all agents have positive ratePerSecond", () => {
    for (const agent of AGENT_REGISTRY) {
      expect(agent.ratePerSecond).toBeGreaterThan(0);
    }
  });

  it("smart-contract agents have pipeline smart-contract", () => {
    const scAgents = AGENT_REGISTRY.filter((a) => a.id === "static" || a.id === "semantic");
    for (const a of scAgents) {
      expect(a.pipeline).toBe("smart-contract");
    }
  });
});

describe("AUDIT_PACKS", () => {
  it("contains quick, standard, full, custom packs", () => {
    const ids = AUDIT_PACKS.map((p) => p.id);
    expect(ids).toContain("quick");
    expect(ids).toContain("standard");
    expect(ids).toContain("full");
    expect(ids).toContain("custom");
  });

  it("full pack contains all 6 agents", () => {
    const full = AUDIT_PACKS.find((p) => p.id === "full")!;
    expect(full.agents).toHaveLength(6);
  });

  it("custom pack has empty agents array", () => {
    const custom = AUDIT_PACKS.find((p) => p.id === "custom")!;
    expect(custom.agents).toHaveLength(0);
  });
});
