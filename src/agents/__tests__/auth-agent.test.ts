import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGenerateContent = vi.hoisted(() => vi.fn());
vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: vi.fn().mockReturnValue({
      generateContent: mockGenerateContent,
    }),
  })),
}));

import { runAuthAgent } from "../auth-agent";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runAuthAgent", () => {
  it("yields findings from LLM response", async () => {
    const findings = [
      {
        severity: "high",
        title: "JWT alg:none Vulnerability",
        location: { line: 5 },
        description: "JWT signature not verified",
        recommendation: "Always verify JWT signature with a strong algorithm",
      },
    ];
    mockGenerateContent.mockResolvedValueOnce({
      response: { text: () => JSON.stringify(findings) },
    });

    const results = [];
    for await (const f of runAuthAgent("jwt.verify(token, '', { algorithms: ['none'] })")) {
      results.push(f);
    }

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("JWT alg:none Vulnerability");
  });

  it("yields nothing on empty array response", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      response: { text: () => "[]" },
    });

    const results = [];
    for await (const f of runAuthAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });

  it("yields nothing on malformed JSON", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      response: { text: () => "error occurred" },
    });

    const results = [];
    for await (const f of runAuthAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });
});
