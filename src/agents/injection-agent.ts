// InjectionAgent — DeepSeek-V3
// bestFor: ["web APIs", "backend services", "database layers"]
import OpenAI from "openai";
import { Finding } from "./types";

const client = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY!,
});

const SYSTEM_PROMPT = `You are an expert code security scanner specializing in injection vulnerability detection.

Analyze the provided code (any language) and identify vulnerabilities across these categories:
- SQL Injection: string concatenation in queries, missing prepared statements/parameterized queries
- Command Injection: exec(), spawn(), eval(), subprocess calls with unsanitized user input
- XSS (Cross-Site Scripting): unescaped output in HTML, innerHTML, dangerouslySetInnerHTML, document.write
- SSRF (Server-Side Request Forgery): HTTP requests built from user input without URL validation/allowlisting
- Template Injection: Jinja2, Handlebars, Pug, EJS or other template engines receiving unescaped user input
- Path Traversal: ../ in file path operations, missing path canonicalization or allowlist checks

Return ONLY a valid JSON array. No markdown, no explanation, just the array:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Short vulnerability name",
    "location": { "line": <number> },
    "description": "What the vulnerability is and the exact exploitation scenario",
    "recommendation": "Specific fix with code pattern if possible"
  }
]

Return [] if no vulnerabilities found.`;

export async function* runInjectionAgent(code: string): AsyncGenerator<Finding> {
  const response = await client.chat.completions.create({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Scan this code for injection vulnerabilities:\n\n\`\`\`\n${code}\n\`\`\``,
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
