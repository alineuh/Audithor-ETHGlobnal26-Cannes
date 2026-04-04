# AudiThor — Design Spec

## Context

ETHGlobal Cannes 2026 hackathon project. **8 hours, 3 people.** AudiThor is a cybersecurity audit platform where AI agents scan code for vulnerabilities and are paid via real-time streaming micro-payments on Hedera. Safe code = less time = less cost. Vulnerable code = more time = more cost.

**Target prizes:** Uniswap ($10K) + Hedera AI & Agentic ($6K) + Hedera No Solidity ($3K) + Chainlink ($6K) = **$25K+**

**Deadline:** Sunday April 5, 2026 at 09:00 AM CEST

---

## Prize-Specific Requirements (MUST DO)

### Hedera — AI & Agentic Payments ($6K, up to 2 teams × $3K)
- [ ] AI agent executing at least one payment/token transfer on **Hedera Testnet**
- [ ] Use **Hedera Agent Kit** (JS/TS or Python), **x402 protocol**, or Hedera SDKs
- [ ] Public GitHub repo with README: setup, architecture, payment flow
- [ ] Demo video ≤5 minutes showing autonomous payment actions
- **Bonus:** x402 for pay-per-request, multi-agent negotiation, HTS custom fee schedules

### Hedera — "No Solidity Allowed" ($3K, up to 3 teams × $1K)
- [ ] Use **only Hedera JS SDK** (`@hashgraph/sdk`) — no smart contracts on Hedera
- [ ] Incorporate **at least 2 native Hedera services**: HTS (payments) + HCS (audit logging)
- [ ] Public GitHub repo with comprehensive README
- [ ] Demo video ≤5 minutes
- **Bonus:** Mirror Node REST API integration, creative HCS usage

### Chainlink — Best CRE Workflow ($4K) + Privacy Standard ($2K)
- [ ] Build, simulate, or deploy a **CRE Workflow** as orchestration layer
- [ ] Integrate at least one blockchain with an **external API, AI agent, or data source**
- [ ] Demo successful **simulation via CRE CLI** or live deployment (simulation is enough!)
- [ ] Use **Confidential HTTP** capability for privacy prize
- **Note:** Chainlink team will deploy successfully simulated workflows to live CRE network during hackathon

### Uniswap Foundation — Best API Integration ($10K: $5K/$3K/$2K)
- [ ] Integrate **Uniswap API with valid API key** from Uniswap Developer Platform
- [ ] Provide **Transaction IDs** demonstrating real onchain execution (testnet OK)
- [ ] Public GitHub repo with clear README
- [ ] Demo video **max 3 minutes** (shorter than other prizes!)
- [ ] **Complete Uniswap Developer Feedback Form** at https://developers.uniswap.org/feedback
- **Note:** UI not required, but must show functional code evidence

---

## Architecture Overview

```
User connects wallet → pays in any token
  → Uniswap API swaps to USDC
    → USDC deposited in Hedera escrow
      → x402 micro-payments stream to agents (every 5-10s)
        → Agents scan code, report findings
          → Audit complete → Chainlink CRE encrypts results
            → Encrypted report on-chain (customer-only access)
              → Unused USDC refunded from escrow
```

---

## Component 1: Token Swap (Uniswap) — Person A

**Goal:** User pays in any ERC-20 token, automatically swapped to USDC.

**API Base URL:** `https://trade-api.gateway.uniswap.org/v1`
**API Key:** Get from https://developers.uniswap.org/ (sign up via Google/GitHub)

**Implementation:**
- Support 3 hardcoded tokens for demo: ETH, DAI, WBTC → USDC
- Flow:
  1. `POST /v1/check_approval` — check if Permit2 approval needed
  2. `POST /v1/quote` — get best route + price (returns `routing` type + `permitData`)
  3. If `permitData` present → user signs with `wallet._signTypedData(domain, types, values)` (EIP-712)
  4. Route based on `routing` type:
     - `DUTCH_V2/V3/PRIORITY` → `POST /v1/order` (gasless UniswapX)
     - `CLASSIC/WRAP/UNWRAP` → `POST /v1/swap` (AMM)
  5. Frontend signs + broadcasts returned transaction via wagmi
- Auth: `x-api-key` header on ALL requests
- **CRITICAL:** Never modify the `data` field from API response
- **CRITICAL:** Save all Transaction IDs for prize submission
- Also consider: **Uniswap AI Toolkit** (`npx skills add Uniswap/uniswap-ai`) — pre-built skills for agent-based swaps

**Files:**
- `src/lib/uniswap.ts` — swap logic (quote, approval check, execute)
- `src/app/api/swap/route.ts` — API route proxying Uniswap calls (hides API key)

---

## Component 2: Streaming Payments (Hedera) — Person A

**Goal:** Escrow HBAR/tokens, stream micro-payments to agent wallets every 5-10 seconds during audit.

**Setup:**
```bash
npm install hedera-agent-kit @hashgraph/sdk @langchain/core langchain @langchain/langgraph dotenv
```
- Get testnet account at https://portal.hedera.com/dashboard
- `.env`: `ACCOUNT_ID=0.0.xxxxx`, `PRIVATE_KEY=0x...`

**Implementation — Hedera Agent Kit approach:**
- Use `HederaLangchainToolkit` with `AgentMode.AUTONOMOUS`
- Agent Kit has **built-in plugins** for HTS transfers + HCS messaging (no raw SDK needed for basic ops)
- For streaming: implement a timer loop that calls HTS transfer every 5-10s

```typescript
// Core pattern
const client = Client.forTestnet().setOperator(ACCOUNT_ID, PrivateKey.fromStringECDSA(PRIVATE_KEY));
const toolkit = new HederaLangchainToolkit({ client, configuration: { plugins: [], context: { mode: AgentMode.AUTONOMOUS } } });
```

**x402-style pattern (manual, since x402 doesn't natively support Hedera yet):**
- Implement HTTP 402 response pattern manually:
  1. Agent requests audit service → backend returns 402 with price per cycle
  2. Backend holds escrow, deducts per cycle via `TransferTransaction`
  3. Each cycle: `new TransferTransaction().addHbarTransfer(escrow, -amount).addHbarTransfer(agent, amount)`
- **Note:** Use HBAR directly for testnet demo (simpler than bridging USDC to Hedera testnet)

**Costs:** $0.0001 per HTS transfer, $0.01 per topic creation, $0.0001 per HCS message

**Files:**
- `src/lib/hedera.ts` — Client init, HTS transfer logic, escrow management
- `src/lib/payment-stream.ts` — Timer-based streaming payment loop + SSE events
- `src/app/api/payment/stream/route.ts` — SSE endpoint for frontend cost ticker

**Key detail:** The frontend will show a live cost ticker. Backend sends SSE events with each payment confirmation. Frontend interpolates between events for smooth animation.

### HCS Audit Logging (for "No Solidity Allowed" prize)

```typescript
// Create topic
const topicId = (await new TopicCreateTransaction().execute(client)).getReceipt(client).topicId;
// Submit message
await new TopicMessageSubmitTransaction({ topicId, message: JSON.stringify(event) }).execute(client);
```

- Log events to HCS during audit lifecycle:
  - `AUDIT_START` — { auditId, customer, language, timestamp }
  - `FINDING` — { auditId, severity, title, timestamp }
  - `AUDIT_COMPLETE` — { auditId, totalFindings, totalCost, duration, timestamp }
  - `PAYMENT` — { auditId, amount, txId, timestamp }
- All events verifiable on Hashscan by customer
- Implementation: ~30 min

**Files:**
- `src/lib/hcs.ts` — HCS topic creation + message submission

---

## Component 3: Chainlink CRE + Privacy — Person B

**Goal:** When audit completes, encrypt results via Confidential HTTP so only the paying customer can access them. Your platform **cannot read its own audit reports** — zero-trust security auditing.

**Setup:**
```bash
# Install CRE CLI (macOS/Linux)
# Download from Chainlink docs, add to PATH
cre --version

# Init project from template
cre init audithor-privacy
cd audithor-privacy && npm install
```

**Implementation:**
- Use `@chainlink/cre-sdk` (TypeScript)
- **Simulation via `cre workflow simulate` is sufficient** for the prize
- Chainlink team will deploy successfully simulated workflows during hackathon
- Start from CRE Templates repo: https://github.com/smartcontractkit/cre-templates/

**CRE Workflow structure:**
```typescript
import { Runner, handler, HTTPClient, ConfidentialHTTPClient, ok, text } from "@chainlink/cre-sdk"

// 1. HTTP Trigger: backend POSTs audit results when complete
// 2. Confidential HTTP: process results inside TEE
//    - Secrets (encryption keys) injected only in enclave via runtime.getSecret()
//    - Results encrypted with customer's public key
//    - Hash of encrypted results computed
// 3. Return encrypted blob + hash for on-chain storage
```

**Key CRE patterns:**
- Always use `.result()` for async ops: `await operation().result()`
- Parse data INSIDE node function, not outside
- Fetch secrets sequentially: `runtime.getSecret({ id: "KEY" }).result()`
- Use `ConfidentialHTTPClient` for privacy (secrets injected in enclave only)
- Simulate: `cre workflow simulate --target http --payload '{"auditResults": "..."}'`

**Config files:**
- `project.yaml` — global settings, RPC endpoints
- `workflow.yaml` — trigger type, schedule, target chain
- `secrets.yaml` — maps env vars for local simulation

**Files:**
- `chainlink/workflow.ts` — CRE workflow (trigger + confidential processing)
- `chainlink/project.yaml` — CRE project config
- `chainlink/workflow.yaml` — workflow config
- `chainlink/secrets.yaml` — secrets mapping
- `src/lib/chainlink-cre.ts` — Backend trigger logic (HTTP POST to CRE)
- `src/app/api/audit/complete/route.ts` — Triggers CRE workflow when audit finishes

---

## Component 4: Frontend (Next.js) — Person B

**Goal:** Wallet connect, audit trigger, live dashboard, encrypted results page.

**Implementation:**
- Next.js 14+ App Router
- RainbowKit + wagmi for wallet connection
- 4 main pages/views:

### Page 1: Connect & Upload
- RainbowKit connect button
- Code upload (paste or file upload)
- Language selector (Solidity, Java, Python)
- Token selector (ETH, DAI, WBTC)
- "Start Audit" button

### Page 2: Live Audit Dashboard
- Real-time cost ticker (interpolated between x402 payments)
- Agent activity feed (which agent is running, findings appearing)
- Payment stream visualization (animated USDC flowing)
- Progress bar per agent

### Page 3: Results
- Encrypted state: show hash + "Decrypt with wallet" button
- User signs message → results decrypted and displayed
- Vulnerability report: severity, location, description, recommendation

### Page 4: Receipt
- Total cost breakdown
- Hedera transaction IDs (verifiable)
- Refund amount

**Files:**
- `src/app/page.tsx` — Landing / connect
- `src/app/audit/page.tsx` — Upload + config
- `src/app/audit/[id]/page.tsx` — Live dashboard
- `src/app/results/[id]/page.tsx` — Encrypted results
- `src/components/CostTicker.tsx` — Live payment animation
- `src/components/AgentFeed.tsx` — Real-time findings feed
- `src/providers/Web3Provider.tsx` — RainbowKit + wagmi config

---

## Component 5: AI Audit Agents — Person C

**Goal:** Agents that scan code and return vulnerability findings.

**Implementation:**
- Node.js service with REST API
- Each agent type is a separate endpoint or worker
- For hackathon: mix of real analysis + curated patterns
- Agent exposes:
  - `POST /audit/start` — { code, language } → returns auditId
  - `GET /audit/:id/status` — SSE stream of findings as they're discovered
  - `GET /audit/:id/results` — final report

**Response format per finding:**
```json
{
  "severity": "critical|high|medium|low|info",
  "title": "Reentrancy Vulnerability",
  "location": { "file": "Contract.sol", "line": 42 },
  "description": "...",
  "recommendation": "..."
}
```

**Key:** The agent must take *variable time* depending on code quality. This is what makes the streaming payment meaningful. More findings = more cycles = more cost.

**Files:**
- `src/agents/orchestrator.ts` — Dispatches to correct agent based on language
- `src/agents/solidity-agent.ts` — Solidity vulnerability scanner
- `src/agents/java-agent.ts` — Java vulnerability scanner
- `src/agents/types.ts` — Shared types for findings, reports

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React, TypeScript, TailwindCSS |
| Wallet | RainbowKit, wagmi, viem |
| Token Swap | Uniswap Trade API (REST) |
| Payments | Hedera Agent Kit + SDK (`@hashgraph/sdk`), x402 protocol, HCS |
| Privacy | Chainlink CRE SDK, Solidity contract |
| AI Agents | Node.js, AI/LLM-powered analysis |
| Styling | TailwindCSS + shadcn/ui |

---

## Team Split (8 hours)

### Person A — Payment Pipeline
| Hours | Task |
|-------|------|
| 0-3 | Hedera testnet setup + x402 streaming payments working |
| 3-5 | Uniswap API integration (quote → swap → USDC) |
| 5-6.5 | Escrow logic + refund mechanism |
| 6.5-7 | HCS audit logging (topic + event messages) |
| 7-8 | Integration with frontend + debug |

### Person B — Frontend + Chainlink
| Hours | Task |
|-------|------|
| 0-3 | Next.js scaffold + RainbowKit + wallet connect + basic pages |
| 3-5 | Live dashboard (cost ticker, agent feed, payment stream viz) |
| 5-7 | Chainlink CRE workflow + AuditResults contract |
| 7-8 | Results page + demo polish |

### Person C — AI Agents
| Hours | Task |
|-------|------|
| 0-4 | Agent audit logic (Solidity focus, Java secondary) |
| 4-6 | REST API for orchestrator (start, status SSE, results) |
| 6-7 | Integration with Person A's payment stream |
| 7-8 | Full flow test |

---

## Integration Points (Critical)

1. **Person A ↔ Person B:** SSE endpoint for payment stream → CostTicker component
2. **Person A ↔ Person C:** x402 payment per agent cycle — agent reports cycle complete → payment fires
3. **Person B ↔ Person C:** Agent findings SSE → AgentFeed component
4. **Person B ↔ Chainlink:** Backend triggers CRE workflow when Person C's agents finish

**Agree on interfaces early (hour 0-1):**
- Payment SSE event format
- Agent findings event format
- Audit start/complete API contract

---

## Testing & Commit Strategy

**Rule: Every feature is tested BEFORE committing. No untested code is pushed.**

### Per-Feature Test Gates

Each feature must pass its test gate before commit + push:

**1. Uniswap Swap**
- Test: Call quote API with ETH → USDC on testnet, verify quote returns valid route
- Test: Execute swap on testnet, verify USDC balance changes
- Test: Save Transaction ID, verify on block explorer
- **Commit only after:** At least one successful swap with TX ID saved
- Complete feedback form: https://developers.uniswap.org/feedback

**2. Hedera x402 Streaming Payments**
- Test: Create escrow account on Hedera testnet, verify on Hashscan
- Test: Execute single HTS transfer (escrow → agent), verify on Hashscan
- Test: Run 3+ consecutive micro-payments at 5-10s intervals, verify all on Hashscan
- Test: Stop stream, verify refund transfer back to user
- **Commit only after:** Full stream cycle (deposit → 3+ payments → refund) verified on Hashscan

**3. HCS Audit Logging**
- Test: Create HCS topic, verify topic ID on Hashscan
- Test: Submit AUDIT_START message, verify on Hashscan
- Test: Submit FINDING + AUDIT_COMPLETE messages, verify readable on Hashscan
- **Commit only after:** All 3 message types visible on Hashscan

**4. Chainlink CRE + Privacy**
- Test: Simulate CRE workflow via CRE CLI, verify simulation passes
- Test: Trigger workflow with mock audit results, verify encrypted output
- Test: Decrypt with authorized wallet, verify plaintext matches original
- **Commit only after:** Successful CRE CLI simulation with encrypt/decrypt cycle

**5. Frontend**
- Test: Wallet connects successfully (RainbowKit)
- Test: Code upload form works, language selector works
- Test: Live dashboard receives SSE events and updates cost ticker
- Test: Results page shows encrypted state, decrypt button works
- **Commit only after:** Each page is visually verified (Puppeteer screenshot)

**6. AI Agents**
- Test: POST /audit/start returns auditId
- Test: GET /audit/:id/status streams findings via SSE
- Test: Vulnerable code produces more findings (longer run) than clean code
- **Commit only after:** Both vulnerable and clean code tested, variable timing confirmed

### Commit Flow

```
Feature coded → Run test gate → All tests pass?
  → YES: git add + commit with descriptive message + push
  → NO: Fix → Re-test → Then commit
```

### Integration Test (before final push)

Full end-to-end flow must work before any "done" claim:
1. Connect wallet → select ETH → upload vulnerable Solidity code
2. Uniswap swaps to USDC (verify TX ID)
3. Hedera escrow receives USDC (verify on Hashscan)
4. Agents run, findings stream to dashboard, cost ticker climbs
5. HCS logs visible on Hashscan during audit
6. Audit completes → Chainlink CRE encrypts results
7. Decrypt with wallet → vulnerability report displayed
8. Unused USDC refunded (verify on Hashscan)
9. Upload clean code → verify it costs significantly less

---

## Demo Script (4 minutes for judges)

1. (30s) "Security audits cost $50K-200K. We built AudiThor: pay only for what you consume."
2. (30s) Connect wallet, select DAI as payment token. Uniswap swaps to USDC.
3. (60s) Upload a vulnerable Solidity contract. Watch the live dashboard: agents scanning, findings appearing, cost ticker climbing in real-time via Hedera x402.
4. (30s) Upload a clean contract. Cost ticker barely moves. "Safe code is cheap."
5. (30s) Show encrypted results on-chain (Chainlink CRE). Click decrypt with wallet. Report appears.
6. (30s) Show refund of unused USDC. Show Hedera explorer with micro-payment trail.
7. (30s) Show Hashscan with HCS audit log: immutable proof of every finding and payment.
8. (30s) Wrap up: "Four prize tracks, one tool. Uniswap for flexibility, Hedera for real-time payments and verifiable logs, Chainlink for privacy."

---

## Key Resources & Links

### Hedera
- Agent Kit (JS/TS): https://github.com/hashgraph/hedera-agent-kit
- JS SDK: https://github.com/hashgraph/hedera-sdk-js
- Token Service docs: https://docs.hedera.com/hedera/sdks-and-apis/sdks/token-service
- Consensus Service docs: https://docs.hedera.com/hedera/sdks-and-apis/sdks/consensus-service
- Getting Started: https://docs.hedera.com/hedera/getting-started
- Code Snippets: https://github.com/hedera-dev/hedera-code-snippets
- Testnet Portal: https://portal.hedera.com/dashboard
- Hashscan Explorer: https://hashscan.io/testnet

### Chainlink
- CRE Documentation: https://docs.chain.link/cre
- CRE Bootcamp: https://smartcontractkit.github.io/cre-bootcamp-2026/
- CRE Templates: https://github.com/smartcontractkit/cre-templates/
- Confidential HTTP: https://docs.chain.link/cre/reference/sdk/confidential-http-client-ts

### Uniswap
- Developer Platform (API key): https://developers.uniswap.org/
- API Docs: https://api-docs.uniswap.org/guides/integration_guide
- AI Toolkit: https://github.com/Uniswap/uniswap-ai
- Feedback Form (REQUIRED): https://developers.uniswap.org/feedback

### x402
- Protocol: https://www.x402.org/
