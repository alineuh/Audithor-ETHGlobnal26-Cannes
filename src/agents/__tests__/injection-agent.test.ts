import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.hoisted(() => vi.fn());
vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
  })),
}));

import { runInjectionAgent } from "../injection-agent";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runInjectionAgent", () => {
  it("yields findings parsed from LLM JSON response", async () => {
    const findings = [
      {
        severity: "critical",
        title: "SQL Injection",
        location: { line: 12 },
        description: "User input concatenated into query",
        recommendation: "Use parameterized queries",
      },
    ];
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(findings) } }],
    });

    const results = [];
    for await (const f of runInjectionAgent("const q = `SELECT * FROM users WHERE id = ${id}`")) {
      results.push(f);
    }

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("SQL Injection");
    expect(results[0].severity).toBe("critical");
  });

  it("yields nothing when LLM returns empty array", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "[]" } }],
    });

    const results = [];
    for await (const f of runInjectionAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });

  it("yields nothing when LLM returns malformed JSON", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "not json at all" } }],
    });

    const results = [];
    for await (const f of runInjectionAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });
});
