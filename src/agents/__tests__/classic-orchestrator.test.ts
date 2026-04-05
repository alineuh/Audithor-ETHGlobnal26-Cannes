import { describe, it, expect, vi, beforeEach } from "vitest";
import { Finding } from "../types";

const finding1: Finding = { severity: "high", title: "SQL Injection", location: { line: 1 }, description: "d", recommendation: "r" };
const finding2: Finding = { severity: "medium", title: "JWT flaw", location: { line: 2 }, description: "d", recommendation: "r" };

async function* yieldOne(f: Finding) { yield f; }
async function* yieldNone() {}

vi.mock("../injection-agent", () => ({ runInjectionAgent: vi.fn() }));
vi.mock("../auth-agent", () => ({ runAuthAgent: vi.fn() }));
vi.mock("../crypto-agent", () => ({ runCryptoAgent: vi.fn() }));
vi.mock("../data-leak-agent", () => ({ runDataLeakAgent: vi.fn() }));
vi.mock("../validator-agent", () => ({ runValidatorAgent: vi.fn() }));

import { runInjectionAgent } from "../injection-agent";
import { runAuthAgent } from "../auth-agent";
import { runCryptoAgent } from "../crypto-agent";
import { runDataLeakAgent } from "../data-leak-agent";
import { runValidatorAgent } from "../validator-agent";
import { runClassicAudit } from "../classic-orchestrator";

describe("runClassicAudit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it("emits agent_start and agent_complete for all 5 agents in order", async () => {
    vi.mocked(runInjectionAgent).mockImplementation(() => yieldNone());
    vi.mocked(runAuthAgent).mockImplementation(() => yieldNone());
    vi.mocked(runCryptoAgent).mockImplementation(() => yieldNone());
    vi.mocked(runDataLeakAgent).mockImplementation(() => yieldNone());
    vi.mocked(runValidatorAgent).mockImplementation(() => yieldNone());

    const events = [];
    for await (const e of runClassicAudit("const x = 1;", ["injection", "auth", "crypto", "data-leak"])) {
      events.push(e);
    }

    const starts = events.filter((e) => e.type === "agent_start").map((e) => e.agent);
    const completes = events.filter((e) => e.type === "agent_complete").map((e) => e.agent);

    expect(starts).toEqual(["injection", "auth", "crypto", "data-leak", "validator"]);
    expect(completes).toEqual(["injection", "auth", "crypto", "data-leak", "validator"]);
  });

  it("emits finding events and passes all findings to validator", async () => {
    vi.mocked(runInjectionAgent).mockImplementation(() => yieldOne(finding1));
    vi.mocked(runAuthAgent).mockImplementation(() => yieldOne(finding2));
    vi.mocked(runCryptoAgent).mockImplementation(() => yieldNone());
    vi.mocked(runDataLeakAgent).mockImplementation(() => yieldNone());
    vi.mocked(runValidatorAgent).mockImplementation(() => yieldNone());

    const events = [];
    for await (const e of runClassicAudit("code", ["injection", "auth", "crypto", "data-leak"])) {
      events.push(e);
    }

    const findings = events.filter((e) => e.type === "finding");
    expect(findings).toHaveLength(2);

    expect(vi.mocked(runValidatorAgent)).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ title: "SQL Injection", source: "injection" }),
        expect.objectContaining({ title: "JWT flaw", source: "auth" }),
      ])
    );
  });

  it("only runs agents in selectedAgents", async () => {
    vi.mocked(runInjectionAgent).mockImplementation(() => yieldOne(finding1));
    vi.mocked(runAuthAgent).mockImplementation(() => yieldOne(finding2));
    vi.mocked(runCryptoAgent).mockImplementation(() => yieldNone());
    vi.mocked(runDataLeakAgent).mockImplementation(() => yieldNone());
    vi.mocked(runValidatorAgent).mockImplementation(() => yieldNone());

    const events = [];
    for await (const e of runClassicAudit("code", ["injection"])) {
      events.push(e);
    }

    const agentStarts = events.filter((e) => e.type === "agent_start").map((e) => e.agent);
    expect(agentStarts).toContain("injection");
    expect(agentStarts).not.toContain("auth");
    expect(agentStarts).not.toContain("crypto");
    expect(agentStarts).not.toContain("data-leak");
    expect(vi.mocked(runAuthAgent)).not.toHaveBeenCalled();
    expect(vi.mocked(runCryptoAgent)).not.toHaveBeenCalled();
  });
});
