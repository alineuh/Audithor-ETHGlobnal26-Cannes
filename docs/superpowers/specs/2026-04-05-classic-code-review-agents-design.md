# Design — Classic Code Review Agents

**Date:** 2026-04-05
**Status:** Approved

## Context

Kronos currently has a smart contract audit pipeline with 3 agents (StaticAgent, SemanticAgent, ValidatorAgent) running via an orchestrator. This spec adds a parallel classic code review pipeline with 4 specialized sequential agents, a shared ValidatorAgent, and a router that auto-detects which pipeline to use.

## Architecture

### New files

```
src/agents/
├── types.ts                  (modified — extended agent names + pipelineType)
├── orchestrator.ts           (modified — renamed SmartContractOrchestrator internally, unchanged API)
├── classic-orchestrator.ts   (new — sequential pipeline)
├── router.ts                 (new — detection + dispatch)
├── injection-agent.ts        (new)
├── auth-agent.ts             (new)
├── crypto-agent.ts           (new)
├── data-leak-agent.ts        (new)
├── static-agent.ts           (unchanged)
├── semantic-agent.ts         (unchanged)
└── validator-agent.ts        (modified — generic for both pipelines)
```

### Flow

```
runAudit(code)
  └── router.ts → detectPipeline(code)
        ├── "smart-contract" → SmartContractOrchestrator (parallel: static + semantic → validator)
        └── "classic"        → ClassicCodeOrchestrator (sequential: injection → auth → crypto → data-leak → validator)
```

### Pipeline detection

Heuristic on the submitted code — no extra LLM call:
- Presence of `pragma solidity`, `contract `, `mapping(`, `address public` → `"smart-contract"`
- Otherwise → `"classic"`

## Types changes (`types.ts`)

```ts
export type AgentName =
  | "static" | "semantic" | "validator"      // smart contract
  | "injection" | "auth" | "crypto" | "data-leak"; // classic

export type PipelineType = "smart-contract" | "classic";

// AuditEvent agent_start gets pipelineType field
{ type: "agent_start"; agent: AgentName; pipeline: PipelineType }
```

## Classic Code Agents

All agents are language-agnostic. The LLM adapts its analysis to whatever language is submitted. Each agent includes `bestFor` metadata in comments for documentation purposes.

### InjectionAgent — DeepSeek-V3, temperature 0.1
`bestFor: ["web APIs", "backend services", "database layers"]`

Vulnerability typologies:
- **SQL Injection** — string concatenation in queries, missing prepared statements
- **Command Injection** — `exec()`, `spawn()`, `eval()` with unsanitized user input
- **XSS** — unescaped output in HTML, `innerHTML`, `dangerouslySetInnerHTML`
- **SSRF** — HTTP requests built from user input without URL validation
- **Template Injection** — Jinja2, Handlebars, etc. with unescaped input
- **Path Traversal** — `../` in file access, missing canonicalization

### AuthAgent — Gemini 1.5 Flash
`bestFor: ["authentication systems", "APIs with user roles", "OAuth flows"]`

Vulnerability typologies:
- **JWT misconfiguration** — `alg: none`, weak secret, missing signature verification
- **IDOR** — resource access without ownership verification
- **Broken Access Control** — admin functions accessible without role check
- **Session Management** — tokens not invalidated on logout, session fixation
- **OAuth/OIDC flaws** — missing state parameter, unvalidated redirect_uri, implicit flow
- **Privilege Escalation** — role modification possible client-side or via parameter

### CryptoAgent — DeepSeek-V3, temperature 0.1
`bestFor: ["any codebase handling secrets, passwords, or encryption"]`

Vulnerability typologies:
- **Hardcoded secrets** — API keys, passwords, tokens in source code
- **Weak hashing** — MD5/SHA1 for passwords, missing salt
- **Insecure PRNG** — `Math.random()` for security tokens, non-crypto UUID
- **Weak encryption** — ECB mode, short keys, reused IV
- **Key management** — unprotected env vars, secrets logged
- **TLS/certificate** — `verify=False`, `rejectUnauthorized: false`

### DataLeakAgent — Gemini 1.5 Flash
`bestFor: ["APIs", "services handling PII or financial data"]`

Vulnerability typologies:
- **Sensitive data in logs** — passwords, tokens, PII logged in plaintext
- **Overpermissive CORS** — `Access-Control-Allow-Origin: *` on authenticated endpoints
- **Information disclosure** — stack traces exposed, verbose error messages in prod
- **Insecure data at rest** — sensitive data unencrypted in DB or files
- **HTTP vs HTTPS** — hardcoded `http://`, missing HSTS
- **Cache-Control** — missing headers on responses containing sensitive data

### ValidatorAgent — Groq/Llama 3.3 70B (shared)

Same logic as current validator, adapted to accept findings from both pipelines. Handles: deduplication, false positive filtering, PoC sketch generation, severity promotion.

The validator prompt is updated to include the pipeline type so it can apply domain-appropriate judgment (e.g., CORS findings are not false positives in a classic context).

## Classic Orchestrator (`classic-orchestrator.ts`)

Sequential execution — each agent runs fully before the next starts. Findings accumulate and are passed to ValidatorAgent at the end.

```
InjectionAgent(code) → findings[]
AuthAgent(code)      → findings[]
CryptoAgent(code)    → findings[]
DataLeakAgent(code)  → findings[]
ValidatorAgent(all findings) → AuditFinding[]
```

SSE events emitted: same `AuditEvent` shape as the smart contract orchestrator — `agent_start`, `finding`, `agent_complete`, `validated`. Frontend needs no changes.

## Router (`router.ts`)

```ts
export function detectPipeline(code: string): PipelineType
export async function* runAudit(code: string): AsyncGenerator<AuditEvent>
```

`runAudit` becomes the single entry point for both pipelines. Existing API routes call `runAudit` without changes.

## Out of scope

- User-selectable pipeline (auto-detection only)
- Gas optimization agent
- Dependency/CVE scanning (requires package manifest, not just source code)
- Per-language specialized prompts
