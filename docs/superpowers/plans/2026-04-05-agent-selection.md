# Agent Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let clients choose which agents run for their audit at submission time, with preset packs and a custom mode, each agent showing its HBAR/s rate.

**Architecture:** A central `agent-registry.ts` defines all agent metadata and preset packs. The `selectedAgents: AgentName[]` array flows from the UI → POST body → AuditRecord → runAudit → orchestrators. ValidatorAgent always runs. The orchestrators skip non-selected agents.

**Tech Stack:** TypeScript, Next.js 16, React, Vitest (tests), Tailwind CSS (UI)

---

## File Map

| Action | Path | Responsibility |
|--------|------|---------------|
| Modify | `src/agents/types.ts` | Add `AgentMeta` interface |
| Create | `src/agents/agent-registry.ts` | AGENT_REGISTRY + AUDIT_PACKS |
| Modify | `src/agents/orchestrator.ts` | Accept + respect selectedAgents |
| Modify | `src/agents/classic-orchestrator.ts` | Filter AGENTS by selectedAgents |
| Modify | `src/agents/router.ts` | Pass selectedAgents through |
| Modify | `src/app/api/audit/start/route.ts` | Accept + validate selectedAgents |
| Modify | `src/app/api/audit/[id]/status/route.ts` | Pass selectedAgents to runAudit |
| Modify | `src/app/audit/page.tsx` | Agent selection UI |
| Modify | `src/agents/__tests__/classic-orchestrator.test.ts` | Update calls to pass selectedAgents |
| Create | `src/agents/__tests__/agent-registry.test.ts` | Registry shape tests |

---

## Task 1: Add AgentMeta type + create agent-registry.ts

**Files:**
- Modify: `src/agents/types.ts`
- Create: `src/agents/agent-registry.ts`
- Create: `src/agents/__tests__/agent-registry.test.ts`

- [ ] **Step 1: Add `AgentMeta` to `src/agents/types.ts`**

After the existing type definitions, add:

```ts
export interface AgentMeta {
  id: AgentName;
  label: string;
  description: string;
  bestFor: string[];
  ratePerSecond: number; // HBAR
  pipeline: PipelineType;
}
```

- [ ] **Step 2: Write the failing test**

Create `src/agents/__tests__/agent-registry.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { AGENT_REGISTRY, AUDIT_PACKS } from "../agent-registry";

describe("AGENT_REGISTRY", () => {
  it("contains exactly 6 agents (excludes validator)", () => {
    expect(AGENT_REGISTRY).toHaveLength(6);
  });

  it("includes all expected agent IDs", () => {
    const ids = AGENT_REGISTRY.map((a) => a.id);
    expect(ids).toContain("static");
    expect(ids).toContain("semantic");
    expect(ids).toContain("injection");
    expect(ids).toContain("auth");
    expect(ids).toContain("crypto");
    expect(ids).toContain("data-leak");
  });

  it("all agents have positive ratePerSecond", () => {
    for (const agent of AGENT_REGISTRY) {
      expect(agent.ratePerSecond).toBeGreaterThan(0);
    }
  });

  it("smart-contract agents have pipeline smart-contract", () => {
    const scAgents = AGENT_REGISTRY.filter((a) => a.id === "static" || a.id === "semantic");
    for (const a of scAgents) {
      expect(a.pipeline).toBe("smart-contract");
    }
  });
});

describe("AUDIT_PACKS", () => {
  it("contains quick, standard, full, custom packs", () => {
    const ids = AUDIT_PACKS.map((p) => p.id);
    expect(ids).toContain("quick");
    expect(ids).toContain("standard");
    expect(ids).toContain("full");
    expect(ids).toContain("custom");
  });

  it("full pack contains all 6 agents", () => {
    const full = AUDIT_PACKS.find((p) => p.id === "full")!;
    expect(full.agents).toHaveLength(6);
  });

  it("custom pack has empty agents array", () => {
    const custom = AUDIT_PACKS.find((p) => p.id === "custom")!;
    expect(custom.agents).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/agent-registry.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — "Cannot find module '../agent-registry'"

- [ ] **Step 4: Create `src/agents/agent-registry.ts`**

```ts
import { AgentMeta, AgentName } from "./types";

export const AGENT_REGISTRY: AgentMeta[] = [
  {
    id: "static",
    label: "Static Scanner",
    description: "Pattern-based: reentrancy, overflow, access control, timestamp dependence",
    bestFor: ["Solidity", "smart contracts"],
    ratePerSecond: 0.05,
    pipeline: "smart-contract",
  },
  {
    id: "semantic",
    label: "Semantic Analyzer",
    description: "Deep DeFi analysis: flash loans, oracle manipulation, MEV, governance attacks",
    bestFor: ["DeFi protocols", "complex contracts"],
    ratePerSecond: 0.08,
    pipeline: "smart-contract",
  },
  {
    id: "injection",
    label: "Injection Scanner",
    description: "SQL injection, XSS, command injection, SSRF, path traversal",
    bestFor: ["web APIs", "backend services"],
    ratePerSecond: 0.04,
    pipeline: "classic",
  },
  {
    id: "auth",
    label: "Auth Analyzer",
    description: "JWT flaws, IDOR, broken access control, OAuth/OIDC, session management",
    bestFor: ["auth systems", "user-facing APIs"],
    ratePerSecond: 0.06,
    pipeline: "classic",
  },
  {
    id: "crypto",
    label: "Crypto Scanner",
    description: "Hardcoded secrets, weak hashing, insecure PRNG, weak encryption, TLS issues",
    bestFor: ["any codebase with secrets or encryption"],
    ratePerSecond: 0.04,
    pipeline: "classic",
  },
  {
    id: "data-leak",
    label: "Data Leak Detector",
    description: "Sensitive data in logs, CORS, info disclosure, insecure storage, cache headers",
    bestFor: ["APIs handling PII or financial data"],
    ratePerSecond: 0.05,
    pipeline: "classic",
  },
];

export const AUDIT_PACKS: Array<{ id: string; label: string; agents: AgentName[] }> = [
  { id: "quick",    label: "Quick Scan",  agents: ["injection", "crypto"] },
  { id: "standard", label: "Standard",   agents: ["injection", "auth", "crypto", "data-leak"] },
  { id: "full",     label: "Full Audit", agents: ["static", "semantic", "injection", "auth", "crypto", "data-leak"] },
  { id: "custom",   label: "Custom",     agents: [] },
];

export const VALID_AGENT_IDS = new Set<AgentName>(AGENT_REGISTRY.map((a) => a.id));
```

- [ ] **Step 5: Run test to verify it passes**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/agent-registry.test.ts --reporter=verbose 2>&1
```

Expected: all 7 tests PASS

- [ ] **Step 6: Verify TypeScript**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

- [ ] **Step 7: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/types.ts src/agents/agent-registry.ts src/agents/__tests__/agent-registry.test.ts && git commit -m "feat: add AgentMeta type and agent registry with packs"
```

---

## Task 2: Update `classic-orchestrator.ts` + fix existing tests

**Files:**
- Modify: `src/agents/classic-orchestrator.ts`
- Modify: `src/agents/__tests__/classic-orchestrator.test.ts`

- [ ] **Step 1: Write new failing test**

Add this test to `src/agents/__tests__/classic-orchestrator.test.ts` (inside the existing `describe` block, after the existing tests):

```ts
  it("only runs agents in selectedAgents", async () => {
    vi.mocked(runInjectionAgent).mockImplementation(() => yieldOne(finding1));
    vi.mocked(runAuthAgent).mockImplementation(() => yieldOne(finding2));
    vi.mocked(runCryptoAgent).mockImplementation(() => yieldNone());
    vi.mocked(runDataLeakAgent).mockImplementation(() => yieldNone());
    vi.mocked(runValidatorAgent).mockImplementation(() => yieldNone());

    const events = [];
    for await (const e of runClassicAudit("code", ["injection"])) {
      events.push(e);
    }

    const agentStarts = events.filter((e) => e.type === "agent_start").map((e) => e.agent);
    expect(agentStarts).toContain("injection");
    expect(agentStarts).not.toContain("auth");
    expect(agentStarts).not.toContain("crypto");
    expect(agentStarts).not.toContain("data-leak");
    expect(vi.mocked(runAuthAgent)).not.toHaveBeenCalled();
    expect(vi.mocked(runCryptoAgent)).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/classic-orchestrator.test.ts --reporter=verbose 2>&1
```

Expected: FAIL — `runClassicAudit` doesn't accept a second argument yet

- [ ] **Step 3: Update `src/agents/classic-orchestrator.ts`**

Replace the full file:

```ts
// ClassicCodeOrchestrator — sequential pipeline for non-Solidity code
// Flow: selected agents in order → ValidatorAgent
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

export async function* runClassicAudit(
  code: string,
  selectedAgents: AgentName[]
): AsyncGenerator<AuditEvent> {
  const allFindings: Array<Finding & { source: AgentName }> = [];
  const activeAgents = AGENTS.filter((a) => selectedAgents.includes(a.name));

  for (const { name, run } of activeAgents) {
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

- [ ] **Step 4: Fix the two existing tests** — they call `runClassicAudit("const x = 1;")` and `runClassicAudit("code")` without `selectedAgents`. Update them to pass all agents:

In `src/agents/__tests__/classic-orchestrator.test.ts`, replace both existing calls:

```ts
// First test: replace
for await (const e of runClassicAudit("const x = 1;")) {
// with:
for await (const e of runClassicAudit("const x = 1;", ["injection", "auth", "crypto", "data-leak"])) {

// Second test: replace
for await (const e of runClassicAudit("code")) {
// with:
for await (const e of runClassicAudit("code", ["injection", "auth", "crypto", "data-leak"])) {
```

- [ ] **Step 5: Run all tests**

```bash
cd /home/linoux/kronos && npx vitest run src/agents/__tests__/classic-orchestrator.test.ts --reporter=verbose 2>&1
```

Expected: 3/3 PASS

- [ ] **Step 6: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/classic-orchestrator.ts src/agents/__tests__/classic-orchestrator.test.ts && git commit -m "feat: add selectedAgents filtering to ClassicCodeOrchestrator"
```

---

## Task 3: Update `orchestrator.ts` (smart-contract)

**Files:**
- Modify: `src/agents/orchestrator.ts`

The smart-contract orchestrator uses a parallel race for static+semantic. With selection, three cases exist: both, static-only, semantic-only, neither.

- [ ] **Step 1: Replace `src/agents/orchestrator.ts`**

```ts
// Orchestrator — smart-contract pipeline
// Runs selected agents (static and/or semantic) in parallel, then ValidatorAgent
import { runStaticAgent } from "./static-agent";
import { runSemanticAgent } from "./semantic-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AgentName, AuditEvent } from "./types";

export async function* runAudit(
  code: string,
  selectedAgents: AgentName[]
): AsyncGenerator<AuditEvent> {
  const runStatic = selectedAgents.includes("static");
  const runSemantic = selectedAgents.includes("semantic");

  const staticFindings: Finding[] = [];
  const semanticFindings: Finding[] = [];

  if (runStatic) yield { type: "agent_start", agent: "static", pipeline: "smart-contract" };
  if (runSemantic) yield { type: "agent_start", agent: "semantic", pipeline: "smart-contract" };

  if (runStatic && runSemantic) {
    // Run both concurrently
    const staticGen = runStaticAgent(code);
    const semanticGen = runSemanticAgent(code);

    type AgentResult =
      | { done: false; agent: "static" | "semantic"; finding: Finding }
      | { done: true; agent: "static" | "semantic" };

    const drainStatic = async (): Promise<AgentResult> => {
      const result = await staticGen.next();
      if (result.done) return { done: true, agent: "static" };
      return { done: false, agent: "static", finding: result.value };
    };

    const drainSemantic = async (): Promise<AgentResult> => {
      const result = await semanticGen.next();
      if (result.done) return { done: true, agent: "semantic" };
      return { done: false, agent: "semantic", finding: result.value };
    };

    let staticDone = false;
    let semanticDone = false;
    const pending: Promise<AgentResult>[] = [drainStatic(), drainSemantic()];

    while (!staticDone || !semanticDone) {
      const result = await Promise.race(
        pending.filter((_, i) => {
          if (i === 0 && staticDone) return false;
          if (i === 1 && semanticDone) return false;
          return true;
        })
      );

      if (result.done) {
        if (result.agent === "static") {
          staticDone = true;
          yield { type: "agent_complete", agent: "static", count: staticFindings.length };
        } else {
          semanticDone = true;
          yield { type: "agent_complete", agent: "semantic", count: semanticFindings.length };
        }
      } else {
        if (result.agent === "static") {
          staticFindings.push(result.finding);
          yield { type: "finding", agent: "static", finding: result.finding };
          pending[0] = drainStatic();
        } else {
          semanticFindings.push(result.finding);
          yield { type: "finding", agent: "semantic", finding: result.finding };
          pending[1] = drainSemantic();
        }
      }
    }
  } else if (runStatic) {
    for await (const finding of runStaticAgent(code)) {
      staticFindings.push(finding);
      yield { type: "finding", agent: "static", finding };
    }
    yield { type: "agent_complete", agent: "static", count: staticFindings.length };
  } else if (runSemantic) {
    for await (const finding of runSemanticAgent(code)) {
      semanticFindings.push(finding);
      yield { type: "finding", agent: "semantic", finding };
    }
    yield { type: "agent_complete", agent: "semantic", count: semanticFindings.length };
  }
  // if neither: fall through to validator (which early-exits on empty findings)

  yield { type: "agent_start", agent: "validator", pipeline: "smart-contract" };

  let validatedCount = 0;
  const taggedFindings = [
    ...staticFindings.map((f) => ({ ...f, source: "static" as const })),
    ...semanticFindings.map((f) => ({ ...f, source: "semantic" as const })),
  ];
  for await (const finding of runValidatorAgent(taggedFindings)) {
    yield { type: "validated", finding };
    validatedCount++;
  }

  yield { type: "agent_complete", agent: "validator", count: validatedCount };
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -20
```

Expected: errors only about router.ts (it still calls old signature) — that's fine, fixed in Task 4

- [ ] **Step 3: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/orchestrator.ts && git commit -m "feat: add selectedAgents filtering to SmartContractOrchestrator"
```

---

## Task 4: Update `router.ts`

**Files:**
- Modify: `src/agents/router.ts`
- Modify: `src/agents/__tests__/router.test.ts`

- [ ] **Step 1: Update `src/agents/router.ts`**

Replace the `runAudit` function (keep `detectPipeline` unchanged):

```ts
import { runAudit as runSmartContractAudit } from "./orchestrator";
import { runClassicAudit } from "./classic-orchestrator";
import { AuditEvent, AgentName, PipelineType } from "./types";

const SOLIDITY_PATTERNS = [
  /pragma\s+solidity/i,
  /\bcontract\s+\w+/i,
  /\bmapping\s*\(/i,
  /\baddress\s+public\b/i,
  /\binterface\s+\w+/i,
  /\blibrary\s+\w+/i,
  /\bmodifier\s+\w+/i,
];

export function detectPipeline(code: string): PipelineType {
  for (const pattern of SOLIDITY_PATTERNS) {
    if (pattern.test(code)) return "smart-contract";
  }
  return "classic";
}

export async function* runAudit(
  code: string,
  selectedAgents: AgentName[]
): AsyncGenerator<AuditEvent> {
  const pipeline = detectPipeline(code);
  if (pipeline === "smart-contract") {
    yield* runSmartContractAudit(code, selectedAgents);
  } else {
    yield* runClassicAudit(code, selectedAgents);
  }
}
```

- [ ] **Step 2: Run the full test suite**

```bash
cd /home/linoux/kronos && npx vitest run --reporter=verbose 2>&1 | tail -15
```

Expected: all tests PASS (router tests still pass since they only test `detectPipeline`)

- [ ] **Step 3: Verify TypeScript**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -20
```

Expected: errors only in `src/app/api/audit/[id]/status/route.ts` (fixed in Task 6) — everything else clean

- [ ] **Step 4: Commit**

```bash
cd /home/linoux/kronos && git add src/agents/router.ts && git commit -m "feat: thread selectedAgents through router"
```

---

## Task 5: Update `POST /api/audit/start`

**Files:**
- Modify: `src/app/api/audit/start/route.ts`

- [ ] **Step 1: Update `src/app/api/audit/start/route.ts`**

Replace the full file:

```ts
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createEscrowAccount } from "@/lib/hedera";
import { createAuditTopic } from "@/lib/hcs";
import { AgentName } from "@/agents/types";
import { VALID_AGENT_IDS } from "@/agents/agent-registry";

export interface AuditRecord {
  id: string;
  code: string;
  language: string;
  token: string;
  walletAddress: string;
  escrowAccountId: string;
  escrowPrivateKey: string;
  topicId: string;
  status: "pending" | "running" | "complete";
  findings: unknown[];
  totalPaid: number;
  startedAt: number;
  selectedAgents: AgentName[];
}

export const audits = new Map<string, AuditRecord>();

export async function POST(req: NextRequest) {
  try {
    const { code, language, token, walletAddress, selectedAgents } = await req.json();

    if (!code || !language || !token || !walletAddress) {
      return NextResponse.json(
        { error: "Missing required fields: code, language, token, walletAddress" },
        { status: 400 }
      );
    }

    if (!Array.isArray(selectedAgents) || selectedAgents.length === 0) {
      return NextResponse.json(
        { error: "selectedAgents must be a non-empty array" },
        { status: 400 }
      );
    }

    const invalidAgents = selectedAgents.filter((id: string) => !VALID_AGENT_IDS.has(id as AgentName));
    if (invalidAgents.length > 0) {
      return NextResponse.json(
        { error: `Invalid agent IDs: ${invalidAgents.join(", ")}` },
        { status: 400 }
      );
    }

    const escrow = await createEscrowAccount(10);
    const topicId = await createAuditTopic();
    const auditId = randomUUID().slice(0, 8);

    const audit: AuditRecord = {
      id: auditId,
      code,
      language,
      token,
      walletAddress,
      escrowAccountId: escrow.accountId,
      escrowPrivateKey: escrow.privateKey,
      topicId,
      status: "pending",
      findings: [],
      totalPaid: 0,
      startedAt: Date.now(),
      selectedAgents: selectedAgents as AgentName[],
    };

    audits.set(auditId, audit);

    return NextResponse.json({ auditId, escrowAccountId: escrow.accountId, topicId });
  } catch (error) {
    console.error("[audit/start] Error:", error);
    return NextResponse.json({ error: "Failed to start audit" }, { status: 500 });
  }
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -20
```

Expected: only the status route error remaining (about runAudit signature)

- [ ] **Step 3: Commit**

```bash
cd /home/linoux/kronos && git add "src/app/api/audit/start/route.ts" && git commit -m "feat: accept and validate selectedAgents in audit start API"
```

---

## Task 6: Update `GET /api/audit/[id]/status`

**Files:**
- Modify: `src/app/api/audit/[id]/status/route.ts`

- [ ] **Step 1: Update the `runAudit` call**

In `src/app/api/audit/[id]/status/route.ts`, find the line:

```ts
for await (const event of runAudit(audit.code)) {
```

Replace with:

```ts
for await (const event of runAudit(audit.code, audit.selectedAgents)) {
```

- [ ] **Step 2: Verify TypeScript compiles clean**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

- [ ] **Step 3: Run full test suite**

```bash
cd /home/linoux/kronos && npx vitest run --reporter=verbose 2>&1 | tail -15
```

Expected: all 29 tests pass (22 existing + 7 new registry tests)

- [ ] **Step 4: Commit**

```bash
cd /home/linoux/kronos && git add "src/app/api/audit/[id]/status/route.ts" && git commit -m "feat: pass selectedAgents from AuditRecord to runAudit"
```

---

## Task 7: UI — Agent Selection in `src/app/audit/page.tsx`

**Files:**
- Modify: `src/app/audit/page.tsx`

- [ ] **Step 1: Replace `src/app/audit/page.tsx`**

```tsx
"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import CodeUpload from "@/components/CodeUpload";
import TokenSelector from "@/components/TokenSelector";
import { SupportedToken } from "@/lib/uniswap";
import { AgentName } from "@/agents/types";
import { AGENT_REGISTRY, AUDIT_PACKS } from "@/agents/agent-registry";

type Language = "solidity" | "java" | "python";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "solidity", label: "Solidity" },
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
];

const STANDARD_PACK = AUDIT_PACKS.find((p) => p.id === "standard")!;

export default function AuditPage() {
  const router = useRouter();
  const { address, isConnected } = useAccount();

  const [selectedToken, setSelectedToken] = useState<SupportedToken>("ETH");
  const [language, setLanguage] = useState<Language>("solidity");
  const [isStarting, setIsStarting] = useState(false);
  const [activePack, setActivePack] = useState<string>("standard");
  const [selectedAgents, setSelectedAgents] = useState<AgentName[]>(STANDARD_PACK.agents);

  const totalRate = useMemo(
    () =>
      AGENT_REGISTRY.filter((a) => selectedAgents.includes(a.id)).reduce(
        (sum, a) => sum + a.ratePerSecond,
        0
      ),
    [selectedAgents]
  );

  const handlePackClick = (packId: string) => {
    const pack = AUDIT_PACKS.find((p) => p.id === packId)!;
    setActivePack(packId);
    if (packId !== "custom") {
      setSelectedAgents([...pack.agents]);
    }
  };

  const toggleAgent = (id: AgentName) => {
    setActivePack("custom");
    setSelectedAgents((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (code: string) => {
    if (!address || selectedAgents.length === 0) return;
    setIsStarting(true);
    try {
      const res = await fetch("/api/audit/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          language,
          token: selectedToken,
          walletAddress: address,
          selectedAgents,
        }),
      });
      const data = await res.json();
      router.push(`/audit/${data.auditId}`);
    } catch (error) {
      console.error("Failed to start audit:", error);
      setIsStarting(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center gap-6">
        <h1 className="text-2xl font-bold">Connect your wallet to start an audit</h1>
        <ConnectButton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
        <h1 className="text-3xl font-bold">New Audit</h1>

        {/* Language Selector */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-300">Language</label>
          <div className="flex gap-3">
            {LANGUAGES.map(({ value, label }) => (
              <button
                key={value}
                onClick={() => setLanguage(value)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors border-2 ${
                  language === value
                    ? "border-green-500 bg-green-500/20 text-white"
                    : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Token Selector */}
        <TokenSelector selected={selectedToken} onChange={setSelectedToken} />

        {/* Agent Selection */}
        <div className="space-y-4">
          <label className="block text-sm font-medium text-gray-300">Select Agents</label>

          {/* Pack buttons */}
          <div className="flex gap-3 flex-wrap">
            {AUDIT_PACKS.map((pack) => (
              <button
                key={pack.id}
                onClick={() => handlePackClick(pack.id)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors border-2 ${
                  activePack === pack.id
                    ? "border-green-500 bg-green-500/20 text-white"
                    : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
                }`}
              >
                {pack.label}
              </button>
            ))}
          </div>

          {/* Agent list */}
          <div className="border border-gray-800 rounded-xl overflow-hidden">
            {AGENT_REGISTRY.map((agent) => {
              const checked = selectedAgents.includes(agent.id);
              return (
                <button
                  key={agent.id}
                  onClick={() => toggleAgent(agent.id)}
                  className={`w-full flex items-center gap-4 px-4 py-3 text-left transition-colors border-b border-gray-800 last:border-0 ${
                    checked ? "bg-gray-900/80" : "bg-black hover:bg-gray-900/40"
                  }`}
                >
                  {/* Checkbox */}
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center border-2 shrink-0 ${
                      checked ? "border-green-500 bg-green-500" : "border-gray-600"
                    }`}
                  >
                    {checked && (
                      <svg className="w-3 h-3 text-black" fill="currentColor" viewBox="0 0 12 12">
                        <path d="M10 3L5 8.5 2 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      </svg>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-white text-sm">{agent.label}</div>
                    <div className="text-xs text-gray-500 truncate">{agent.bestFor.join(", ")}</div>
                  </div>

                  {/* Rate */}
                  <div className="text-sm text-gray-400 shrink-0">
                    {agent.ratePerSecond.toFixed(2)} HBAR/s
                  </div>
                </button>
              );
            })}

            {/* Validator row — always included */}
            <div className="flex items-center gap-4 px-4 py-3 bg-black/60 border-t border-gray-800">
              <div className="w-5 h-5 rounded flex items-center justify-center border-2 border-green-500/50 shrink-0">
                <svg className="w-3 h-3 text-green-500" fill="currentColor" viewBox="0 0 12 12">
                  <path d="M10 3L5 8.5 2 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-gray-400 text-sm">Validator Agent</div>
                <div className="text-xs text-gray-600">always included — deduplicates & confirms findings</div>
              </div>
              <div className="text-sm text-green-600 shrink-0">free (Groq)</div>
            </div>
          </div>

          {/* Total rate + validation */}
          <div className="flex items-center justify-between px-1">
            {selectedAgents.length === 0 ? (
              <p className="text-sm text-red-400">Select at least one agent</p>
            ) : (
              <p className="text-sm text-gray-500">{selectedAgents.length} agent{selectedAgents.length > 1 ? "s" : ""} selected</p>
            )}
            <p className="text-sm font-medium text-white">
              Total: <span className="text-green-400">{totalRate.toFixed(2)} HBAR/s</span>
            </p>
          </div>
        </div>

        {/* Code Upload */}
        <CodeUpload
          onCodeSubmit={handleSubmit}
          disabled={isStarting || selectedAgents.length === 0}
        />

        {isStarting && (
          <div className="text-center text-gray-400 animate-pulse">Starting audit...</div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd /home/linoux/kronos && npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

- [ ] **Step 3: Run full test suite one final time**

```bash
cd /home/linoux/kronos && npx vitest run --reporter=verbose 2>&1 | tail -15
```

Expected: all 29 tests pass

- [ ] **Step 4: Commit**

```bash
cd /home/linoux/kronos && git add src/app/audit/page.tsx && git commit -m "feat: add agent selection UI with packs and per-agent rates"
```
