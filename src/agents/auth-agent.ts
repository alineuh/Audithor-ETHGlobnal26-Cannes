// AuthAgent — Gemini 1.5 Flash
// bestFor: ["authentication systems", "APIs with user roles", "OAuth flows"]
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Finding } from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

const SYSTEM_PROMPT = `You are a senior application security engineer specializing in authentication and authorization vulnerabilities.

Analyze the provided code (any language) and identify vulnerabilities across these categories:
- JWT misconfiguration: alg:none, weak or hardcoded secret, missing signature verification, missing expiry check
- IDOR (Insecure Direct Object Reference): accessing resources by ID without verifying the requester owns them
- Broken Access Control: admin or privileged functions callable without role/permission checks
- Session Management: tokens not invalidated on logout, missing session expiry, session fixation vulnerabilities
- OAuth/OIDC flaws: missing state parameter (CSRF), unvalidated redirect_uri, use of implicit flow, token leakage
- Privilege Escalation: user role or permissions modifiable client-side or via unprotected API parameter

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Short vulnerability name",
    "location": { "line": <number> },
    "description": "What the vulnerability is and how it can be exploited",
    "recommendation": "Specific fix with code pattern if possible"
  }
]

Return [] if no vulnerabilities found.`;

export async function* runAuthAgent(code: string): AsyncGenerator<Finding> {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: { temperature: 0.1, maxOutputTokens: 2000 },
  });

  const result = await model.generateContent([
    SYSTEM_PROMPT,
    `Scan this code for authentication and authorization vulnerabilities:\n\n\`\`\`\n${code}\n\`\`\``,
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
