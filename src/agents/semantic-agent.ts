// SemanticAgent — Gemini 1.5 Flash
// Deep semantic analysis: business logic, DeFi-specific risks, state machine correctness
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Finding } from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

const SYSTEM_PROMPT = `You are a senior smart contract auditor specializing in deep semantic analysis and DeFi-specific vulnerabilities.

Your focus areas (NOT covered by basic static scanners):
- Flash loan attack vectors (price manipulation, liquidity drain, callback exploitation)
- Oracle manipulation (spot price reliance, TWAP bypass, sandwich attacks)
- MEV vulnerabilities (frontrunning, backrunning, sandwich exposure)
- Logic flaws in tokenomics (fee-on-transfer token edge cases, rebasing token issues)
- Governance attack vectors (flash loan governance, low quorum exploits)
- Cross-contract interaction bugs (callback reentrancy, delegatecall storage collision)
- Invariant violations (protocol assumptions that can be broken)
- Economic exploits (inflation attacks on vaults, donation attacks, rounding errors)

Analyze the full contract logic, not just individual functions.

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Short vulnerability name",
    "location": { "line": <number> },
    "description": "The attack scenario with specific impact (funds at risk, governance broken, etc.)",
    "recommendation": "Mitigation strategy with implementation guidance"
  }
]

Return [] if no vulnerabilities found.`;

export async function* runSemanticAgent(code: string): AsyncGenerator<Finding> {
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const result = await model.generateContent([
    SYSTEM_PROMPT,
    `Perform deep semantic analysis on this smart contract:\n\n\`\`\`\n${code}\n\`\`\``,
  ]);

  const content = result.response.text();

  let findings: Finding[] = [];
  try {
    const match = content.match(/\[[\s\S]*\]/);
    if (match) findings = JSON.parse(match[0]);
  } catch {
    findings = [];
  }

  for (const finding of findings) {
    await new Promise((r) => setTimeout(r, 800 + Math.random() * 1000));
    yield finding;
  }
}
