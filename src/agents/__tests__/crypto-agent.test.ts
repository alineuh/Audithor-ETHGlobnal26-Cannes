import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.hoisted(() => vi.fn());
vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
  })),
}));

import { runCryptoAgent } from "../crypto-agent";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runCryptoAgent", () => {
  it("yields findings from LLM response", async () => {
    const findings = [
      {
        severity: "critical",
        title: "Hardcoded API Key",
        location: { line: 3 },
        description: "AWS secret key hardcoded in source",
        recommendation: "Move to environment variable",
      },
    ];
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(findings) } }],
    });

    const results = [];
    for await (const f of runCryptoAgent(`const AWS_SECRET = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";`)) {
      results.push(f);
    }

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("Hardcoded API Key");
  });

  it("yields nothing on empty array", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "[]" } }],
    });

    const results = [];
    for await (const f of runCryptoAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });

  it("yields nothing on malformed JSON", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "no findings here" } }],
    });

    const results = [];
    for await (const f of runCryptoAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });
});
