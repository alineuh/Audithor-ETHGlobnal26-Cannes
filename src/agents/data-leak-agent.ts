// DataLeakAgent — Gemini 1.5 Flash
// bestFor: ["APIs", "services handling PII or financial data"]
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Finding } from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

const SYSTEM_PROMPT = `You are a senior application security engineer specializing in data exposure and information leakage vulnerabilities.

Analyze the provided code (any language) and identify vulnerabilities across these categories:
- Sensitive data in logs: passwords, tokens, PII, credit card numbers, SSNs logged in plaintext via console.log, logger, print, etc.
- Overpermissive CORS: Access-Control-Allow-Origin set to * on endpoints that require authentication or return sensitive data
- Information disclosure: detailed stack traces or error messages returned to clients in production, verbose error responses revealing internal structure
- Insecure data at rest: sensitive data (PII, passwords, tokens) stored unencrypted in databases, files, localStorage, or cookies without httpOnly/secure flags
- HTTP vs HTTPS: hardcoded http:// URLs for sensitive endpoints, missing HSTS header configuration, mixed content
- Missing Cache-Control: sensitive API responses missing Cache-Control: no-store headers, allowing browsers or proxies to cache private data

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Short vulnerability name",
    "location": { "line": <number> },
    "description": "What data is exposed and to whom",
    "recommendation": "Specific fix with code pattern if possible"
  }
]

Return [] if no vulnerabilities found.`;

export async function* runDataLeakAgent(code: string): AsyncGenerator<Finding> {
  const model = genAI.getGenerativeModel({
    model: "gemini-1.5-flash",
    generationConfig: { temperature: 0.1, maxOutputTokens: 2000 },
  });

  const result = await model.generateContent([
    SYSTEM_PROMPT,
    `Scan this code for data exposure and information leakage vulnerabilities:\n\n\`\`\`\n${code}\n\`\`\``,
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
    yield finding;
  }
}
