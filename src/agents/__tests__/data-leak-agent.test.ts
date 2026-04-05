import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGenerateContent = vi.hoisted(() => vi.fn());
vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: vi.fn().mockReturnValue({
      generateContent: mockGenerateContent,
    }),
  })),
}));

import { runDataLeakAgent } from "../data-leak-agent";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runDataLeakAgent", () => {
  it("yields findings from LLM response", async () => {
    const findings = [
      {
        severity: "high",
        title: "Sensitive Data in Logs",
        location: { line: 8 },
        description: "User password logged in plaintext",
        recommendation: "Never log passwords or tokens",
      },
    ];
    mockGenerateContent.mockResolvedValueOnce({
      response: { text: () => JSON.stringify(findings) },
    });

    const results = [];
    for await (const f of runDataLeakAgent(`console.log('login attempt', { user, password })`)) {
      results.push(f);
    }

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("Sensitive Data in Logs");
  });

  it("yields nothing on empty array", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      response: { text: () => "[]" },
    });

    const results = [];
    for await (const f of runDataLeakAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });

  it("yields nothing on malformed JSON", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      response: { text: () => "nothing found" },
    });

    const results = [];
    for await (const f of runDataLeakAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });
});
