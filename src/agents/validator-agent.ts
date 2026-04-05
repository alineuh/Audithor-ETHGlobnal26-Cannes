// ValidatorAgent — Groq (Llama 3.3 70B)
// Cross-validates findings from StaticAgent + SemanticAgent.
// Filters false positives, deduplicates, and adds attack PoC sketches to confirmed findings.
import Groq from "groq-sdk";
import { Finding, AuditFinding } from "./types";

const client = new Groq({ apiKey: process.env.GROQ_API_KEY! });

const SYSTEM_PROMPT = `You are a smart contract security expert validating audit findings from two independent scanners.

Your job:
1. Deduplicate findings that describe the same vulnerability (keep the most detailed one)
2. Filter false positives — mark findings with "confirmed": false if they're clearly incorrect
3. For confirmed findings, add a brief attack proof-of-concept sketch in the validatorNote field
4. Promote severity if the combined context reveals higher impact than either scanner noted

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Finding title",
    "location": { "line": <number> },
    "description": "Refined description",
    "recommendation": "Best recommendation from either source",
    "confirmed": true|false,
    "validatorNote": "Brief PoC sketch or reason for rejection (1-2 sentences)"
  }
]`;

export async function* runValidatorAgent(
  staticFindings: Finding[],
  semanticFindings: Finding[]
): AsyncGenerator<AuditFinding> {
  if (staticFindings.length === 0 && semanticFindings.length === 0) return;

  const allFindings = [
    ...staticFindings.map((f) => ({ ...f, source: "static" })),
    ...semanticFindings.map((f) => ({ ...f, source: "semantic" })),
  ];

  const response = await client.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Validate and consolidate these findings from two independent scanners:\n\n${JSON.stringify(allFindings, null, 2)}`,
      },
    ],
    max_tokens: 3000,
    temperature: 0.1,
  });

  const content = response.choices[0]?.message?.content ?? "[]";

  let findings: AuditFinding[] = [];
  try {
    const match = content.match(/\[[\s\S]*\]/);
    if (match) findings = JSON.parse(match[0]);
  } catch {
    findings = [];
  }

  for (const finding of findings) {
    await new Promise((r) => setTimeout(r, 500 + Math.random() * 600));
    yield { ...finding, agent: "validator" };
  }
}
