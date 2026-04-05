# Design — Agent Selection

**Date:** 2026-04-05
**Status:** Approved

## Goal

Let clients choose which agents run for their audit at submission time, with preset packs and a custom mode. Each agent has a hardcoded HBAR/s rate displayed before launch. ValidatorAgent always runs (free, Groq).

## Architecture

### New file
- `src/agents/agent-registry.ts` — agent metadata + audit packs (single source of truth)

### Modified files
- `src/agents/types.ts` — add `AgentMeta` type
- `src/agents/router.ts` — `runAudit(code, selectedAgents)` signature
- `src/agents/orchestrator.ts` — filter static/semantic based on selectedAgents
- `src/agents/classic-orchestrator.ts` — filter AGENTS array based on selectedAgents
- `src/app/api/audit/start/route.ts` — accept `selectedAgents: AgentName[]`, validate, store
- `src/app/api/audit/[id]/status/route.ts` — pass `audit.selectedAgents` to `runAudit`
- `src/app/audit/page.tsx` — add agent selection UI (packs + custom checkboxes + rates)

## Agent Registry

```ts
export interface AgentMeta {
  id: AgentName;
  label: string;
  description: string;
  bestFor: string[];
  ratePerSecond: number; // HBAR
  pipeline: PipelineType;
}

export const AGENT_REGISTRY: AgentMeta[] = [
  { id: "static",    label: "Static Scanner",    ratePerSecond: 0.05, pipeline: "smart-contract",
    description: "Pattern-based: reentrancy, overflow, access control, timestamp dependence",
    bestFor: ["Solidity", "smart contracts"] },
  { id: "semantic",  label: "Semantic Analyzer", ratePerSecond: 0.08, pipeline: "smart-contract",
    description: "Deep DeFi analysis: flash loans, oracle manipulation, MEV, governance attacks",
    bestFor: ["DeFi protocols", "complex contracts"] },
  { id: "injection", label: "Injection Scanner", ratePerSecond: 0.04, pipeline: "classic",
    description: "SQL injection, XSS, command injection, SSRF, path traversal",
    bestFor: ["web APIs", "backend services"] },
  { id: "auth",      label: "Auth Analyzer",     ratePerSecond: 0.06, pipeline: "classic",
    description: "JWT flaws, IDOR, broken access control, OAuth/OIDC, session management",
    bestFor: ["auth systems", "user-facing APIs"] },
  { id: "crypto",    label: "Crypto Scanner",    ratePerSecond: 0.04, pipeline: "classic",
    description: "Hardcoded secrets, weak hashing, insecure PRNG, weak encryption, TLS issues",
    bestFor: ["any codebase with secrets or encryption"] },
  { id: "data-leak", label: "Data Leak Detector",ratePerSecond: 0.05, pipeline: "classic",
    description: "Sensitive data in logs, CORS, info disclosure, insecure storage, cache headers",
    bestFor: ["APIs handling PII or financial data"] },
];

export const AUDIT_PACKS = [
  { id: "quick",    label: "Quick Scan",  agents: ["injection", "crypto"] as AgentName[] },
  { id: "standard", label: "Standard",   agents: ["injection", "auth", "crypto", "data-leak"] as AgentName[] },
  { id: "full",     label: "Full Audit", agents: ["static", "semantic", "injection", "auth", "crypto", "data-leak"] as AgentName[] },
  { id: "custom",   label: "Custom",     agents: [] as AgentName[] },
];
```

ValidatorAgent is NOT in the registry — always runs automatically after selected agents complete.

## API Changes

### POST /api/audit/start
New required field: `selectedAgents: AgentName[]`
- Validation: array must be non-empty, all values must be valid AgentName values present in AGENT_REGISTRY
- `AuditRecord` gains `selectedAgents: AgentName[]` field
- Returns 400 if selectedAgents is missing or invalid

### GET /api/audit/[id]/status
Reads `audit.selectedAgents` from AuditRecord, passes it to `runAudit(code, selectedAgents)`.

## Orchestrator Changes

### router.ts
```ts
export async function* runAudit(code: string, selectedAgents: AgentName[]): AsyncGenerator<AuditEvent>
```
Detects pipeline, delegates to the appropriate orchestrator with selectedAgents.

### orchestrator.ts (smart-contract)
```ts
export async function* runAudit(code: string, selectedAgents: AgentName[]): AsyncGenerator<AuditEvent>
```
- Only starts StaticAgent if `selectedAgents.includes("static")`
- Only starts SemanticAgent if `selectedAgents.includes("semantic")`
- If neither selected: skip directly to ValidatorAgent with empty findings (validator returns early since findings.length === 0)
- If only one selected: runs single agent (no parallel race needed), then validator

### classic-orchestrator.ts
```ts
export async function* runClassicAudit(code: string, selectedAgents: AgentName[]): AsyncGenerator<AuditEvent>
```
- Filters AGENTS array: `AGENTS.filter(a => selectedAgents.includes(a.name))`
- Rest of logic unchanged

## UI — `src/app/audit/page.tsx`

New section below the code editor, above the submit button: **"Select Agents"**

**Pack row** (4 buttons): Quick Scan / Standard / Full Audit / Custom
- Clicking a pack checks the corresponding agents
- Clicking Custom deselects all and enables individual checkboxes

**Agent list** (shown in Custom mode or as read-only in pack mode):
```
☑ Injection Scanner     web APIs, backend services     0.04 HBAR/s
☑ Auth Analyzer         auth systems, APIs             0.06 HBAR/s
☑ Crypto Scanner        secrets, encryption            0.04 HBAR/s
☑ Data Leak Detector    PII, financial data            0.05 HBAR/s
☐ Static Scanner        Solidity, smart contracts      0.05 HBAR/s
☐ Semantic Analyzer     DeFi protocols                 0.08 HBAR/s
```

**Footer row**: `✓ Validator Agent — always included · free (Groq)` + `Total: X.XX HBAR/s`

**State management**: `selectedAgents: AgentName[]` in component state, initialized to "standard" pack. `POST /api/audit/start` body includes `selectedAgents`.

## Out of scope
- Per-agent cost accumulation in the payment stream (stream rate stays flat for now)
- Saving preferred agent config per wallet
- Agent availability / dynamic enabling
