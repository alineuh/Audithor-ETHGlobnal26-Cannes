// CryptoAgent — DeepSeek-V3
// bestFor: ["any codebase handling secrets, passwords, or encryption"]
import OpenAI from "openai";
import { Finding } from "./types";

const client = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY!,
});

const SYSTEM_PROMPT = `You are an expert cryptography and secrets security scanner.

Analyze the provided code (any language) and identify vulnerabilities across these categories:
- Hardcoded secrets: API keys, passwords, tokens, private keys, connection strings embedded in source code
- Weak hashing: use of MD5 or SHA1 for passwords, missing password salt, low iteration count in KDFs
- Insecure PRNG: Math.random(), random.random(), rand() used for security-sensitive values (tokens, IDs, OTPs)
- Weak encryption: ECB mode, keys shorter than 128 bits, hardcoded or reused IV/nonce, deprecated algorithms (DES, RC4)
- Key management: cryptographic keys or secrets stored in unprotected config files, environment variables logged, keys committed to source
- TLS/Certificate issues: verify=False, rejectUnauthorized: false, ssl._create_unverified_context(), certificate pinning disabled

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Short vulnerability name",
    "location": { "line": <number> },
    "description": "What the vulnerability is and the specific risk it poses",
    "recommendation": "Specific fix with code pattern if possible"
  }
]

Return [] if no vulnerabilities found.`;

export async function* runCryptoAgent(code: string): AsyncGenerator<Finding> {
  const response = await client.chat.completions.create({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Scan this code for cryptography and secrets vulnerabilities:\n\n\`\`\`\n${code}\n\`\`\``,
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
    yield finding;
  }
}
