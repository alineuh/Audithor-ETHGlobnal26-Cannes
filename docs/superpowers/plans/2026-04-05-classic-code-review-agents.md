# Classic Code Review Agents Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a classic code review pipeline (injection, auth, crypto, data-leak agents) that runs sequentially, with a router that auto-detects smart-contract vs classic code and dispatches to the correct pipeline.

**Architecture:** A `router.ts` exposes `runAudit(code)` as the single entry point. It calls `detectPipeline(code)` to choose between the existing smart-contract orchestrator (parallel) or the new classic orchestrator (sequential). Both pipelines yield the same `AuditEvent` shape. The API status route only needs its import updated.

**Tech Stack:** TypeScript, DeepSeek-V3 (OpenAI SDK), Gemini 1.5 Flash (@google/generative-ai), Groq/Llama 3.3 70B (groq-sdk), Vitest (tests)

---

## File Map

| Action | Path | Responsibility |
|--------|------|---------------|
| Modify | `src/agents/types.ts` | Add `AgentName`, `PipelineType`, move `AuditEvent` here |
| Modify | `src/agents/orchestrator.ts` | Import `AuditEvent` from types instead of defining it |
| Modify | `src/agents/validator-agent.ts` | Accept generic findings (not just static+semantic), update prompt |
| Create | `src/agents/router.ts` | `detectPipeline()` + `runAudit()` entry point |
| Create | `src/agents/classic-orchestrator.ts` | Sequential pipeline: injection→auth→crypto→data-leak→validator |
| Create | `src/agents/injection-agent.ts` | SQL/XSS/command/SSRF/template/path traversal |
| Create | `src/agents/auth-agent.ts` | JWT/IDOR/access control/sessions/OAuth/privesc |
| Create | `src/agents/crypto-agent.ts` | Hardcoded secrets/weak hashing/PRNG/encryption/TLS |
| Create | `src/agents/data-leak-agent.ts` | Logs/CORS/info disclosure/data at rest/HTTP/cache |
| Modify | `src/app/api/audit/[id]/status/route.ts` | Update import from orchestrator → router |
| Create | `vitest.config.ts` | Vitest config with `@/` path alias |
| Create | `src/agents/__tests__/router.test.ts` | Tests for detectPipeline |
| Create | `src/agents/__tests__/injection-agent.test.ts` | Tests for InjectionAgent |
| Create | `src/agents/__tests__/auth-agent.test.ts` | Tests for AuthAgent |
| Create | `src/agents/__tests__/crypto-agent.test.ts` | Tests for CryptoAgent |
| Create | `src/agents/__tests__/data-leak-agent.test.ts` | Tests for DataLeakAgent |
| Create | `src/agents/__tests__/classic-orchestrator.test.ts` | Tests for sequential pipeline events |

---

## Task 1: Setup Vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json`

- [ ] **Step 1: Install Vitest**

```bash
cd /home/linoux/kronos && npm install --save-dev vitest
```

Expected: vitest appears in devDependencies in package.json

- [ ] **Step 2: Create vitest config**

Create `vitest.config.ts` at project root:

```ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
```

- [ ] **Step 3: Add test scripts to package.json**

In `package.json`, add to the `"scripts"` block:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Verify Vitest works**

```bash
cd /home/linoux/kronos && npx vitest run --reporter=verbose 2>&1 | head -20
```

Expected: "No test files found" or a passing run (not a config error)

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add vitest.config.ts package.json package-lock.json && git commit -m "feat: add vitest test runner"
```

---

## Task 2: Update `types.ts`

**Files:**
- Modify: `src/agents/types.ts`

- [ ] **Step 1: Replace the file contents**

```ts
export type AgentName =
  | "static"
  | "semantic"
  | "validator"
  | "injection"
  | "auth"
  | "crypto"
  | "data-leak";

export type PipelineType = "smart-contract" | "classic";

export interface Finding {
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  location: { line: number; file?: string };
  description: string;
  recommendation: string;
}

export interface AuditFinding extends Finding {
  agent: AgentName;
  confirmed?: boolean;
  validatorNote?: string;
}

export type AuditEvent =
  | { type: "agent_start"; agent: AgentName; pipeline: PipelineType }
  | { type: "finding"; agent: AgentName; finding: Finding }
  | { type: "validated"; finding: AuditFinding }
  | { type: "agent_complete"; agent: AgentName; count: number };
```

- [ ] **Step 2: Update `orchestrator.ts` — remove local AuditEvent, import from types**

In `src/agents/orchestrator.ts`, replace the import line and the local `AuditEvent` type definition.

Current top of file:
```ts
import { runStaticAgent } from "./static-agent";
import { runSemanticAgent } from "./semantic-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AuditFinding } from "./types";

export type AuditEvent =
  | { type: "agent_start"; agent: "static" | "semantic" | "validator" }
  | { type: "finding"; agent: "static" | "semantic"; finding: Finding }
  | { type: "validated"; finding: AuditFinding }
  | { type: "agent_complete"; agent: "static" | "semantic" | "validator"; count: number };
```

Replace with:
```ts
import { runStaticAgent } from "./static-agent";
import { runSemanticAgent } from "./semantic-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AuditFinding, AuditEvent } from "./types";
```

- [ ] **Step 3: Fix `agent_start` yield in `orchestrator.ts`**

The two `agent_start` yields must now include `pipeline`. Find these lines in `orchestrator.ts`:

```ts
  yield { type: "agent_start", agent: "static" };
  yield { type: "agent_start", agent: "semantic" };
```

Replace with:
```ts
  yield { type: "agent_start", agent: "static", pipeline: "smart-contract" };
  yield { type: "agent_start", agent: "semantic", pipeline: "smart-contract" };
```

And the validator start:
```ts
  yield { type: "agent_start", agent: "validator" };
```

Replace with:
```ts
  yield { type: "agent_start", agent: "validator", pipeline: "smart-contract" };
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -30
```

Expected: no errors

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/types.ts src/agents/orchestrator.ts && git commit -m "feat: extend types with AgentName, PipelineType, shared AuditEvent"
```

---

## Task 3: Create `router.ts` + tests

**Files:**
- Create: `src/agents/router.ts`
- Create: `src/agents/__tests__/router.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/agents/__tests__/router.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { detectPipeline } from "../router";

describe("detectPipeline", () => {
  it("detects Solidity by pragma", () => {
    const code = `pragma solidity ^0.8.0;\ncontract Token {}`;
    expect(detectPipeline(code)).toBe("smart-contract");
  });

  it("detects Solidity by contract keyword", () => {
    const code = `contract MyToken is ERC20 {\n  mapping(address => uint) balances;\n}`;
    expect(detectPipeline(code)).toBe("smart-contract");
  });

  it("detects Solidity by mapping", () => {
    const code = `mapping(address => uint256) public balances;`;
    expect(detectPipeline(code)).toBe("smart-contract");
  });

  it("classifies TypeScript as classic", () => {
    const code = `import express from 'express';\nconst app = express();\napp.get('/', (req, res) => res.send('ok'));`;
    expect(detectPipeline(code)).toBe("classic");
  });

  it("classifies Python as classic", () => {
    const code = `from flask import Flask\napp = Flask(__name__)\n@app.route('/')\ndef index(): return 'ok'`;
    expect(detectPipeline(code)).toBe("classic");
  });

  it("classifies empty string as classic", () => {
    expect(detectPipeline("")).toBe("classic");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/router.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../router'"

- [ ] **Step 3: Create `router.ts`**

Create `src/agents/router.ts`:

```ts
import { runAudit as runSmartContractAudit } from "./orchestrator";
import { runClassicAudit } from "./classic-orchestrator";
import { AuditEvent, PipelineType } from "./types";

const SOLIDITY_PATTERNS = [
  /pragma\s+solidity/,
  /\bcontract\s+\w+/,
  /\bmapping\s*\(/,
  /\baddress\s+public\b/,
];

export function detectPipeline(code: string): PipelineType {
  for (const pattern of SOLIDITY_PATTERNS) {
    if (pattern.test(code)) return "smart-contract";
  }
  return "classic";
}

export async function* runAudit(code: string): AsyncGenerator<AuditEvent> {
  const pipeline = detectPipeline(code);
  if (pipeline === "smart-contract") {
    yield* runSmartContractAudit(code);
  } else {
    yield* runClassicAudit(code);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/router.test.ts --reporter=verbose 2>&1
```

Expected: all 6 tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/router.ts src/agents/__tests__/router.test.ts && git commit -m "feat: add pipeline router with Solidity auto-detection"
```

---

## Task 4: Create `injection-agent.ts` + tests

**Files:**
- Create: `src/agents/injection-agent.ts`
- Create: `src/agents/__tests__/injection-agent.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/agents/__tests__/injection-agent.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.fn();
vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
  })),
}));

import { runInjectionAgent } from "../injection-agent";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runInjectionAgent", () => {
  it("yields findings parsed from LLM JSON response", async () => {
    const findings = [
      {
        severity: "critical",
        title: "SQL Injection",
        location: { line: 12 },
        description: "User input concatenated into query",
        recommendation: "Use parameterized queries",
      },
    ];
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(findings) } }],
    });

    const results = [];
    for await (const f of runInjectionAgent("const q = `SELECT * FROM users WHERE id = ${id}`")) {
      results.push(f);
    }

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe("SQL Injection");
    expect(results[0].severity).toBe("critical");
  });

  it("yields nothing when LLM returns empty array", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "[]" } }],
    });

    const results = [];
    for await (const f of runInjectionAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });

  it("yields nothing when LLM returns malformed JSON", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "not json at all" } }],
    });

    const results = [];
    for await (const f of runInjectionAgent("const x = 1;")) {
      results.push(f);
    }

    expect(results).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/injection-agent.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../injection-agent'"

- [ ] **Step 3: Create `injection-agent.ts`**

Create `src/agents/injection-agent.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/injection-agent.test.ts --reporter=verbose 2>&1
```

Expected: all 3 tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/injection-agent.ts src/agents/__tests__/injection-agent.test.ts && git commit -m "feat: add InjectionAgent (SQL/XSS/command/SSRF/template/path traversal)"
```

---

## Task 5: Create `auth-agent.ts` + tests

**Files:**
- Create: `src/agents/auth-agent.ts`
- Create: `src/agents/__tests__/auth-agent.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/agents/__tests__/auth-agent.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGenerateContent = vi.fn();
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/auth-agent.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../auth-agent'"

- [ ] **Step 3: Create `auth-agent.ts`**

Create `src/agents/auth-agent.ts`:

```ts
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
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/auth-agent.test.ts --reporter=verbose 2>&1
```

Expected: all 3 tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/auth-agent.ts src/agents/__tests__/auth-agent.test.ts && git commit -m "feat: add AuthAgent (JWT/IDOR/access control/sessions/OAuth)"
```

---

## Task 6: Create `crypto-agent.ts` + tests

**Files:**
- Create: `src/agents/crypto-agent.ts`
- Create: `src/agents/__tests__/crypto-agent.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/agents/__tests__/crypto-agent.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.fn();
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/crypto-agent.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../crypto-agent'"

- [ ] **Step 3: Create `crypto-agent.ts`**

Create `src/agents/crypto-agent.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/crypto-agent.test.ts --reporter=verbose 2>&1
```

Expected: all 3 tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/crypto-agent.ts src/agents/__tests__/crypto-agent.test.ts && git commit -m "feat: add CryptoAgent (hardcoded secrets/weak hashing/PRNG/encryption/TLS)"
```

---

## Task 7: Create `data-leak-agent.ts` + tests

**Files:**
- Create: `src/agents/data-leak-agent.ts`
- Create: `src/agents/__tests__/data-leak-agent.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/agents/__tests__/data-leak-agent.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGenerateContent = vi.fn();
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/data-leak-agent.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../data-leak-agent'"

- [ ] **Step 3: Create `data-leak-agent.ts`**

Create `src/agents/data-leak-agent.ts`:

```ts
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
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/data-leak-agent.test.ts --reporter=verbose 2>&1
```

Expected: all 3 tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/data-leak-agent.ts src/agents/__tests__/data-leak-agent.test.ts && git commit -m "feat: add DataLeakAgent (logs/CORS/info disclosure/data at rest/HTTP/cache)"
```

---

## Task 8: Update `validator-agent.ts`

**Files:**
- Modify: `src/agents/validator-agent.ts`

The validator currently hardcodes "two independent scanners" in its prompt and expects `source: "static" | "semantic"`. It must accept findings from any agents in both pipelines.

- [ ] **Step 1: Update the system prompt and input type**

Replace the contents of `src/agents/validator-agent.ts`:

```ts
// ValidatorAgent — Groq (Llama 3.3 70B)
// Shared across smart-contract and classic pipelines.
// Cross-validates all findings: deduplicates, filters false positives,
// adds PoC sketches to confirmed findings.
import Groq from "groq-sdk";
import { Finding, AuditFinding, AgentName } from "./types";

const client = new Groq({ apiKey: process.env.GROQ_API_KEY! });

const SYSTEM_PROMPT = `You are a security expert validating findings from multiple independent code scanners.

Your job:
1. Deduplicate findings that describe the same vulnerability (keep the most detailed one)
2. Filter false positives — mark findings with "confirmed": false if they are clearly incorrect
3. For confirmed findings, add a brief attack proof-of-concept sketch in the validatorNote field
4. Promote severity if the combined context reveals higher impact than any single scanner noted

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {
    "severity": "critical|high|medium|low|info",
    "title": "Finding title",
    "location": { "line": <number> },
    "description": "Refined description",
    "recommendation": "Best recommendation from any source",
    "confirmed": true|false,
    "validatorNote": "Brief PoC sketch or reason for rejection (1-2 sentences)"
  }
]`;

export async function* runValidatorAgent(
  findings: Array<Finding & { source: AgentName }>
): AsyncGenerator<AuditFinding> {
  if (findings.length === 0) return;

  const response = await client.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Validate and consolidate these findings from multiple independent scanners:\n\n${JSON.stringify(findings, null, 2)}`,
      },
    ],
    max_tokens: 3000,
    temperature: 0.1,
  });

  const content = response.choices[0]?.message?.content ?? "[]";

  let validated: AuditFinding[] = [];
  try {
    const match = content.match(/\[[\s\S]*\]/);
    if (match) validated = JSON.parse(match[0]);
  } catch {
    validated = [];
  }

  for (const finding of validated) {
    await new Promise((r) => setTimeout(r, 500 + Math.random() * 600));
    yield { ...finding, agent: "validator" };
  }
}
```

- [ ] **Step 2: Fix `orchestrator.ts` call to `runValidatorAgent`**

The orchestrator currently calls `runValidatorAgent(staticFindings, semanticFindings)` with two separate arrays. It must now call with a single merged array with `source` tags.

In `src/agents/orchestrator.ts`, find:

```ts
  for await (const finding of runValidatorAgent(staticFindings, semanticFindings)) {
```

Replace with:

```ts
  const taggedFindings = [
    ...staticFindings.map((f) => ({ ...f, source: "static" as const })),
    ...semanticFindings.map((f) => ({ ...f, source: "semantic" as const })),
  ];
  for await (const finding of runValidatorAgent(taggedFindings)) {
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -30
```

Expected: no errors

- [ ] **Step 4: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/validator-agent.ts src/agents/orchestrator.ts && git commit -m "feat: make ValidatorAgent generic for both pipelines"
```

---

## Task 9: Create `classic-orchestrator.ts` + tests

**Files:**
- Create: `src/agents/classic-orchestrator.ts`
- Create: `src/agents/__tests__/classic-orchestrator.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/agents/__tests__/classic-orchestrator.test.ts`:

```ts
import { describe, it, expect, vi } from "vitest";
import { Finding } from "../types";

const finding1: Finding = { severity: "high", title: "SQL Injection", location: { line: 1 }, description: "d", recommendation: "r" };
const finding2: Finding = { severity: "medium", title: "JWT flaw", location: { line: 2 }, description: "d", recommendation: "r" };

async function* yieldOne(f: Finding) { yield f; }
async function* yieldNone() {}

vi.mock("../injection-agent", () => ({ runInjectionAgent: vi.fn() }));
vi.mock("../auth-agent", () => ({ runAuthAgent: vi.fn() }));
vi.mock("../crypto-agent", () => ({ runCryptoAgent: vi.fn() }));
vi.mock("../data-leak-agent", () => ({ runDataLeakAgent: vi.fn() }));
vi.mock("../validator-agent", () => ({ runValidatorAgent: vi.fn() }));

import { runInjectionAgent } from "../injection-agent";
import { runAuthAgent } from "../auth-agent";
import { runCryptoAgent } from "../crypto-agent";
import { runDataLeakAgent } from "../data-leak-agent";
import { runValidatorAgent } from "../validator-agent";
import { runClassicAudit } from "../classic-orchestrator";

describe("runClassicAudit", () => {
  it("emits agent_start and agent_complete for all 5 agents", async () => {
    vi.mocked(runInjectionAgent).mockImplementation(() => yieldNone());
    vi.mocked(runAuthAgent).mockImplementation(() => yieldNone());
    vi.mocked(runCryptoAgent).mockImplementation(() => yieldNone());
    vi.mocked(runDataLeakAgent).mockImplementation(() => yieldNone());
    vi.mocked(runValidatorAgent).mockImplementation(() => yieldNone());

    const events = [];
    for await (const e of runClassicAudit("const x = 1;")) {
      events.push(e);
    }

    const starts = events.filter((e) => e.type === "agent_start").map((e) => e.agent);
    const completes = events.filter((e) => e.type === "agent_complete").map((e) => e.agent);

    expect(starts).toEqual(["injection", "auth", "crypto", "data-leak", "validator"]);
    expect(completes).toEqual(["injection", "auth", "crypto", "data-leak", "validator"]);
  });

  it("emits finding events and passes all findings to validator", async () => {
    vi.mocked(runInjectionAgent).mockImplementation(() => yieldOne(finding1));
    vi.mocked(runAuthAgent).mockImplementation(() => yieldOne(finding2));
    vi.mocked(runCryptoAgent).mockImplementation(() => yieldNone());
    vi.mocked(runDataLeakAgent).mockImplementation(() => yieldNone());
    vi.mocked(runValidatorAgent).mockImplementation(() => yieldNone());

    const events = [];
    for await (const e of runClassicAudit("code")) {
      events.push(e);
    }

    const findings = events.filter((e) => e.type === "finding");
    expect(findings).toHaveLength(2);

    // validator received both findings
    expect(vi.mocked(runValidatorAgent)).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ title: "SQL Injection", source: "injection" }),
        expect.objectContaining({ title: "JWT flaw", source: "auth" }),
      ])
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/classic-orchestrator.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../classic-orchestrator'"

- [ ] **Step 3: Create `classic-orchestrator.ts`**

Create `src/agents/classic-orchestrator.ts`:

```ts
// ClassicCodeOrchestrator — sequential pipeline for non-Solidity code
// Flow: InjectionAgent → AuthAgent → CryptoAgent → DataLeakAgent → ValidatorAgent
import { runInjectionAgent } from "./injection-agent";
import { runAuthAgent } from "./auth-agent";
import { runCryptoAgent } from "./crypto-agent";
import { runDataLeakAgent } from "./data-leak-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AgentName, AuditEvent } from "./types";

type ClassicAgentName = "injection" | "auth" | "crypto" | "data-leak";

const AGENTS: Array<{ name: ClassicAgentName; run: (code: string) => AsyncGenerator<Finding> }> = [
  { name: "injection", run: runInjectionAgent },
  { name: "auth", run: runAuthAgent },
  { name: "crypto", run: runCryptoAgent },
  { name: "data-leak", run: runDataLeakAgent },
];

export async function* runClassicAudit(code: string): AsyncGenerator<AuditEvent> {
  const allFindings: Array<Finding & { source: AgentName }> = [];

  for (const { name, run } of AGENTS) {
    yield { type: "agent_start", agent: name, pipeline: "classic" };
    let count = 0;

    for await (const finding of run(code)) {
      allFindings.push({ ...finding, source: name });
      yield { type: "finding", agent: name, finding };
      count++;
    }

    yield { type: "agent_complete", agent: name, count };
  }

  yield { type: "agent_start", agent: "validator", pipeline: "classic" };
  let validatedCount = 0;

  for await (const finding of runValidatorAgent(allFindings)) {
    yield { type: "validated", finding };
    validatedCount++;
  }

  yield { type: "agent_complete", agent: "validator", count: validatedCount };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/classic-orchestrator.test.ts --reporter=verbose 2>&1
```

Expected: all tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/classic-orchestrator.ts src/agents/__tests__/classic-orchestrator.test.ts && git commit -m "feat: add ClassicCodeOrchestrator with sequential agent pipeline"
```

---

## Task 10: Wire router + update API status route

**Files:**
- Modify: `src/app/api/audit/[id]/status/route.ts`

- [ ] **Step 1: Update import in status route**

In `src/app/api/audit/[id]/status/route.ts`, change line 4:

```ts
import { runAudit } from "@/agents/orchestrator";
```

to:

```ts
import { runAudit } from "@/agents/router";
```

- [ ] **Step 2: Run full test suite**

```bash
cd /home/linoux/kronos && npx vitest run --reporter=verbose 2>&1
```

Expected: all tests pass across all test files

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -30
```

Expected: no errors

- [ ] **Step 4: Run all tests one final time**

```bash
cd /home/linoux/kronos && npx vitest run --reporter=verbose 2>&1
```

Expected: all tests PASS

- [ ] **Step 5: Commit**

```bash
cd /home/linoux/kronos && git add src/app/api/audit/\[id\]/status/route.ts && git commit -m "feat: wire router as single runAudit entry point for both pipelines"
```
