// StaticAgent — DeepSeek-V3 via OpenAI-compatible API
// Fast pattern-based vulnerability scanner: reentrancy, access control, overflow, etc.
import OpenAI from "openai";
import { Finding } from "./types";

const client = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY!,
});

const SYSTEM_PROMPT = `You are an expert smart contract security scanner specializing in pattern-based vulnerability detection.

Analyze the provided code and identify vulnerabilities across these categories:
- Reentrancy (external calls before state updates, missing reentrancy guards)
- Access control (missing onlyOwner/modifiers, public sensitive functions, tx.origin auth)
- Integer overflow/underflow (unchecked arithmetic in Solidity <0.8, unsafe casting)
- Unchecked return values (low-level .call() without success check)
- Self-destruct risks (unprotected selfdestruct calls)
- Timestamp dependence (block.timestamp for randomness or time locks)
- Denial of service (unbounded loops, push-over-pull patterns)

Return ONLY a valid JSON array. No markdown, no explanation, just the array:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Short vulnerability name",
    "location": { "line": <number> },
    "description": "What the vulnerability is and the exact risk it poses",
    "recommendation": "Specific fix with code pattern if possible"
  }
]

Return [] if no vulnerabilities found.`;

export async function* runStaticAgent(code: string): AsyncGenerator<Finding> {
  const response = await client.chat.completions.create({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Scan this smart contract for vulnerabilities:\n\n\`\`\`\n${code}\n\`\`\``,
      },
    ],
    max_tokens: 2000,
    temperature: 0.1,
  });

  const content = response.choices[0]?.message?.content ?? "[]";

  let findings: Finding[] = [];
  try {
    const match = content.match(/\[[\s\S]*\]/);
    if (match) findings = JSON.parse(match[0]);
  } catch {
    findings = [];
  }

  for (const finding of findings) {
    await new Promise((r) => setTimeout(r, 600 + Math.random() * 800));
    yield finding;
  }
}
