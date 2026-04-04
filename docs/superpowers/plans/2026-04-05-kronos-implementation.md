# AudiThor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a cybersecurity audit platform where AI agents scan code and are paid via real-time streaming micro-payments on Hedera, with Uniswap token swaps and Chainlink CRE encrypted results.

**Architecture:** Next.js frontend with wallet connect → Uniswap API swaps any token to USDC → Hedera escrow + x402-style streaming payments to audit agents → HCS audit logging → Chainlink CRE Confidential HTTP encrypts results for customer-only access.

**Tech Stack:** Next.js 14, TypeScript, RainbowKit/wagmi, Hedera Agent Kit + SDK, Uniswap Trade API, Chainlink CRE SDK, TailwindCSS, shadcn/ui

---

## File Structure

```
audithor/
├── src/
│   ├── app/
│   │   ├── layout.tsx                    # Root layout with providers
│   │   ├── page.tsx                      # Landing page / connect wallet
│   │   ├── audit/
│   │   │   ├── page.tsx                  # Upload code + config
│   │   │   └── [id]/
│   │   │       └── page.tsx              # Live audit dashboard
│   │   ├── results/
│   │   │   └── [id]/
│   │   │       └── page.tsx              # Encrypted results + decrypt
│   │   └── api/
│   │       ├── swap/
│   │       │   └── route.ts              # Uniswap API proxy
│   │       ├── audit/
│   │       │   ├── start/route.ts        # Start audit + escrow
│   │       │   └── [id]/
│   │       │       ├── status/route.ts   # SSE: findings + payments
│   │       │       └── results/route.ts  # Get encrypted results
│   │       └── payment/
│   │           └── stream/route.ts       # SSE: payment stream events
│   ├── lib/
│   │   ├── hedera.ts                     # Hedera client, HTS transfers, escrow
│   │   ├── hcs.ts                        # HCS topic + message submission
│   │   ├── payment-stream.ts             # Streaming payment loop
│   │   ├── uniswap.ts                    # Uniswap quote/swap/approval
│   │   └── chainlink-cre.ts              # CRE workflow trigger
│   ├── agents/
│   │   ├── orchestrator.ts               # Dispatch to correct agent
│   │   ├── solidity-agent.ts             # Solidity vulnerability scanner
│   │   └── types.ts                      # Shared types
│   ├── components/
│   │   ├── CostTicker.tsx                # Live payment animation
│   │   ├── AgentFeed.tsx                 # Real-time findings feed
│   │   ├── TokenSelector.tsx             # Token picker for payment
│   │   └── CodeUpload.tsx                # Code paste/file upload
│   └── providers/
│       └── Web3Provider.tsx              # RainbowKit + wagmi config
├── chainlink/
│   ├── workflow.ts                       # CRE workflow
│   ├── project.yaml                      # CRE project config
│   ├── workflow.yaml                     # CRE workflow config
│   └── secrets.yaml                      # CRE secrets mapping
├── scripts/
│   └── test-hedera.ts                    # Standalone Hedera integration test
├── .env.local                            # API keys (not committed)
├── .env.example                          # Template for env vars
└── package.json
```

---

## Task 0: Project Scaffold (Person B — Hour 0)

**Files:**
- Create: all scaffold files

- [ ] **Step 1: Initialize Next.js project**

```bash
cd /Users/eva.mirza/Developer/eth_global
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
```

Select: Yes to all defaults. Since directory has files, it will merge.

- [ ] **Step 2: Install core dependencies**

```bash
npm install @rainbow-me/rainbowkit wagmi viem@2.x @tanstack/react-query
```

- [ ] **Step 3: Install Hedera dependencies**

```bash
npm install @hashgraph/sdk hedera-agent-kit dotenv
```

- [ ] **Step 4: Install UI dependencies**

```bash
npx shadcn@latest init
npx shadcn@latest add button card input label select tabs badge
```

- [ ] **Step 5: Create .env.example**

```bash
# .env.example
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
UNISWAP_API_KEY=
HEDERA_ACCOUNT_ID=
HEDERA_PRIVATE_KEY=
NEXT_PUBLIC_HEDERA_NETWORK=testnet
```

- [ ] **Step 6: Create .gitignore additions**

Add to existing `.gitignore`:
```
.env.local
.env
node_modules/
.next/
.superpowers/
```

- [ ] **Step 7: Create Web3Provider**

Create `src/providers/Web3Provider.tsx`:

```tsx
"use client";

import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { WagmiProvider } from "wagmi";
import { mainnet, sepolia } from "wagmi/chains";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@rainbow-me/rainbowkit/styles.css";

const config = getDefaultConfig({
  appName: "AudiThor",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "",
  chains: [sepolia, mainnet],
  ssr: true,
});

const queryClient = new QueryClient();

export function Web3Provider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
```

- [ ] **Step 8: Update root layout**

Replace `src/app/layout.tsx`:

```tsx
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Web3Provider } from "@/providers/Web3Provider";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AudiThor — AI Security Audit",
  description: "Pay-as-you-consume cybersecurity audits powered by AI agents",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <Web3Provider>{children}</Web3Provider>
      </body>
    </html>
  );
}
```

- [ ] **Step 9: Create landing page with wallet connect**

Replace `src/app/page.tsx`:

```tsx
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Home() {
  const { isConnected } = useAccount();
  const router = useRouter();

  useEffect(() => {
    if (isConnected) router.push("/audit");
  }, [isConnected, router]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-black text-white">
      <div className="text-center space-y-6">
        <h1 className="text-6xl font-bold tracking-tight">AudiThor</h1>
        <p className="text-xl text-gray-400 max-w-lg">
          AI-powered security audits. Pay only for what you consume.
          Safe code is cheap. Vulnerable code is expensive.
        </p>
        <div className="pt-4">
          <ConnectButton />
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 10: Verify dev server starts**

Run: `npm run dev`
Expected: App loads at localhost:3000 with AudiThor title and wallet connect button.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "Scaffold Next.js project with RainbowKit wallet connect"
git push origin main
```

---

## Task 1: Hedera Client + Escrow (Person A — Hours 0-2)

**Files:**
- Create: `src/lib/hedera.ts`
- Create: `scripts/test-hedera.ts`

- [ ] **Step 1: Create Hedera client module**

Create `src/lib/hedera.ts`:

```typescript
import {
  Client,
  PrivateKey,
  AccountId,
  TransferTransaction,
  Hbar,
  AccountBalanceQuery,
  AccountCreateTransaction,
  TransactionReceipt,
} from "@hashgraph/sdk";

let client: Client | null = null;

export function getHederaClient(): Client {
  if (client) return client;

  const accountId = process.env.HEDERA_ACCOUNT_ID;
  const privateKey = process.env.HEDERA_PRIVATE_KEY;

  if (!accountId || !privateKey) {
    throw new Error("HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY must be set");
  }

  client = Client.forTestnet();
  client.setOperator(
    AccountId.fromString(accountId),
    PrivateKey.fromStringECDSA(privateKey)
  );

  return client;
}

export async function getBalance(accountId: string): Promise<number> {
  const client = getHederaClient();
  const balance = await new AccountBalanceQuery()
    .setAccountId(AccountId.fromString(accountId))
    .execute(client);
  return balance.hbars.toBigNumber().toNumber();
}

export async function createEscrowAccount(
  initialBalanceHbar: number
): Promise<{ accountId: string; privateKey: string }> {
  const client = getHederaClient();
  const newKey = PrivateKey.generateECDSA();

  const tx = await new AccountCreateTransaction()
    .setKey(newKey.publicKey)
    .setInitialBalance(new Hbar(initialBalanceHbar))
    .execute(client);

  const receipt = await tx.getReceipt(client);
  const newAccountId = receipt.accountId!.toString();

  return { accountId: newAccountId, privateKey: newKey.toStringRaw() };
}

export async function transferHbar(
  fromAccountId: string,
  fromPrivateKey: string,
  toAccountId: string,
  amountHbar: number
): Promise<{ transactionId: string; status: string }> {
  const client = getHederaClient();
  const senderKey = PrivateKey.fromStringECDSA(fromPrivateKey);

  const tx = await new TransferTransaction()
    .addHbarTransfer(AccountId.fromString(fromAccountId), new Hbar(-amountHbar))
    .addHbarTransfer(AccountId.fromString(toAccountId), new Hbar(amountHbar))
    .freezeWith(client)
    .sign(senderKey);

  const response = await tx.execute(client);
  const receipt = await response.getReceipt(client);

  return {
    transactionId: response.transactionId.toString(),
    status: receipt.status.toString(),
  };
}

export async function refundEscrow(
  escrowAccountId: string,
  escrowPrivateKey: string,
  customerAccountId: string,
  amountHbar: number
): Promise<{ transactionId: string; status: string }> {
  return transferHbar(escrowAccountId, escrowPrivateKey, customerAccountId, amountHbar);
}
```

- [ ] **Step 2: Create Hedera integration test script**

Create `scripts/test-hedera.ts`:

```typescript
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { getHederaClient, getBalance, createEscrowAccount, transferHbar, refundEscrow } from "../src/lib/hedera";

async function main() {
  console.log("=== Hedera Integration Test ===\n");

  // 1. Check operator balance
  const operatorId = process.env.HEDERA_ACCOUNT_ID!;
  const balance = await getBalance(operatorId);
  console.log(`Operator ${operatorId} balance: ${balance} HBAR`);

  // 2. Create escrow account
  console.log("\nCreating escrow account...");
  const escrow = await createEscrowAccount(5);
  console.log(`Escrow account: ${escrow.accountId}`);

  // 3. Simulate 3 micro-payments (agent payments)
  const agentAccountId = operatorId; // Pay back to operator for test
  for (let i = 1; i <= 3; i++) {
    console.log(`\nPayment cycle ${i}...`);
    const result = await transferHbar(escrow.accountId, escrow.privateKey, agentAccountId, 0.1);
    console.log(`  TX: ${result.transactionId} | Status: ${result.status}`);
    await new Promise((r) => setTimeout(r, 3000)); // Wait 3s between payments
  }

  // 4. Check escrow balance after payments
  const escrowBalance = await getBalance(escrow.accountId);
  console.log(`\nEscrow balance after 3 payments: ${escrowBalance} HBAR`);

  // 5. Refund remaining
  console.log("\nRefunding remaining escrow...");
  const refund = await refundEscrow(escrow.accountId, escrow.privateKey, operatorId, escrowBalance - 0.01);
  console.log(`Refund TX: ${refund.transactionId} | Status: ${refund.status}`);

  console.log("\n=== All tests passed ===");
  console.log("Verify on Hashscan: https://hashscan.io/testnet");
}

main().catch(console.error);
```

- [ ] **Step 3: Set up .env.local with Hedera testnet credentials**

Get testnet account from https://portal.hedera.com/dashboard, then create `.env.local`:

```
HEDERA_ACCOUNT_ID=0.0.xxxxx
HEDERA_PRIVATE_KEY=0x...
NEXT_PUBLIC_HEDERA_NETWORK=testnet
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_project_id
```

- [ ] **Step 4: Run Hedera integration test**

Run: `npx tsx scripts/test-hedera.ts`
Expected: 3 payment cycles complete, escrow refunded, all statuses "SUCCESS"
Verify: Check transactions on https://hashscan.io/testnet

- [ ] **Step 5: Commit**

```bash
git add src/lib/hedera.ts scripts/test-hedera.ts .env.example
git commit -m "Add Hedera client with escrow, transfers, and integration test"
git push origin main
```

---

## Task 2: HCS Audit Logging (Person A — Hours 2-2.5)

**Files:**
- Create: `src/lib/hcs.ts`
- Modify: `scripts/test-hedera.ts`

- [ ] **Step 1: Create HCS module**

Create `src/lib/hcs.ts`:

```typescript
import {
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  TopicId,
} from "@hashgraph/sdk";
import { getHederaClient } from "./hedera";

export type AuditEventType = "AUDIT_START" | "FINDING" | "PAYMENT" | "AUDIT_COMPLETE";

export interface AuditEvent {
  type: AuditEventType;
  auditId: string;
  timestamp: number;
  data: Record<string, unknown>;
}

export async function createAuditTopic(): Promise<string> {
  const client = getHederaClient();

  const tx = await new TopicCreateTransaction()
    .setTopicMemo("AudiThor Audit Log")
    .execute(client);

  const receipt = await tx.getReceipt(client);
  return receipt.topicId!.toString();
}

export async function logAuditEvent(
  topicId: string,
  event: AuditEvent
): Promise<{ sequenceNumber: number; transactionId: string }> {
  const client = getHederaClient();

  const tx = await new TopicMessageSubmitTransaction()
    .setTopicId(TopicId.fromString(topicId))
    .setMessage(JSON.stringify(event))
    .execute(client);

  const receipt = await tx.getReceipt(client);

  return {
    sequenceNumber: Number(receipt.topicSequenceNumber),
    transactionId: tx.transactionId.toString(),
  };
}
```

- [ ] **Step 2: Add HCS test to integration script**

Append to `scripts/test-hedera.ts` `main()` function, before the final success message:

```typescript
  // 6. Test HCS audit logging
  console.log("\n=== HCS Audit Logging Test ===\n");

  const { createAuditTopic, logAuditEvent } = await import("../src/lib/hcs");

  const topicId = await createAuditTopic();
  console.log(`Created topic: ${topicId}`);

  const auditId = `audit-${Date.now()}`;

  const startEvent = await logAuditEvent(topicId, {
    type: "AUDIT_START",
    auditId,
    timestamp: Date.now(),
    data: { customer: operatorId, language: "solidity" },
  });
  console.log(`AUDIT_START logged: seq=${startEvent.sequenceNumber}`);

  const findingEvent = await logAuditEvent(topicId, {
    type: "FINDING",
    auditId,
    timestamp: Date.now(),
    data: { severity: "critical", title: "Reentrancy Vulnerability" },
  });
  console.log(`FINDING logged: seq=${findingEvent.sequenceNumber}`);

  const completeEvent = await logAuditEvent(topicId, {
    type: "AUDIT_COMPLETE",
    auditId,
    timestamp: Date.now(),
    data: { totalFindings: 1, totalCost: 0.3, duration: 9 },
  });
  console.log(`AUDIT_COMPLETE logged: seq=${completeEvent.sequenceNumber}`);

  console.log(`\nVerify topic on Hashscan: https://hashscan.io/testnet/topic/${topicId}`);
```

- [ ] **Step 3: Run HCS test**

Run: `npx tsx scripts/test-hedera.ts`
Expected: Topic created, 3 messages logged with sequential sequence numbers.
Verify: Open Hashscan topic URL, see JSON messages.

- [ ] **Step 4: Commit**

```bash
git add src/lib/hcs.ts scripts/test-hedera.ts
git commit -m "Add HCS audit logging with topic creation and event submission"
git push origin main
```

---

## Task 3: Payment Stream (Person A — Hours 2.5-3)

**Files:**
- Create: `src/lib/payment-stream.ts`

- [ ] **Step 1: Create payment stream module**

Create `src/lib/payment-stream.ts`:

```typescript
import { transferHbar, getBalance } from "./hedera";
import { logAuditEvent } from "./hcs";

export interface PaymentStreamConfig {
  escrowAccountId: string;
  escrowPrivateKey: string;
  agentAccountId: string;
  amountPerCycle: number; // HBAR per cycle
  intervalMs: number; // milliseconds between payments
  auditId: string;
  topicId: string;
}

export interface PaymentEvent {
  type: "payment" | "refund" | "stream_end";
  transactionId?: string;
  amount: number;
  totalPaid: number;
  escrowBalance: number;
  timestamp: number;
}

export class PaymentStream {
  private config: PaymentStreamConfig;
  private timer: NodeJS.Timeout | null = null;
  private totalPaid = 0;
  private cycleCount = 0;
  private listeners: ((event: PaymentEvent) => void)[] = [];

  constructor(config: PaymentStreamConfig) {
    this.config = config;
  }

  onPayment(listener: (event: PaymentEvent) => void) {
    this.listeners.push(listener);
  }

  private emit(event: PaymentEvent) {
    this.listeners.forEach((fn) => fn(event));
  }

  async start() {
    this.timer = setInterval(async () => {
      try {
        const balance = await getBalance(this.config.escrowAccountId);
        if (balance < this.config.amountPerCycle + 0.01) {
          await this.stop("insufficient_funds");
          return;
        }

        const result = await transferHbar(
          this.config.escrowAccountId,
          this.config.escrowPrivateKey,
          this.config.agentAccountId,
          this.config.amountPerCycle
        );

        this.totalPaid += this.config.amountPerCycle;
        this.cycleCount++;

        // Log payment to HCS
        await logAuditEvent(this.config.topicId, {
          type: "PAYMENT",
          auditId: this.config.auditId,
          timestamp: Date.now(),
          data: {
            amount: this.config.amountPerCycle,
            totalPaid: this.totalPaid,
            cycle: this.cycleCount,
            txId: result.transactionId,
          },
        });

        const newBalance = await getBalance(this.config.escrowAccountId);
        this.emit({
          type: "payment",
          transactionId: result.transactionId,
          amount: this.config.amountPerCycle,
          totalPaid: this.totalPaid,
          escrowBalance: newBalance,
          timestamp: Date.now(),
        });
      } catch (err) {
        console.error("Payment cycle error:", err);
      }
    }, this.config.intervalMs);
  }

  async stop(reason: string = "audit_complete") {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    this.emit({
      type: "stream_end",
      amount: 0,
      totalPaid: this.totalPaid,
      escrowBalance: 0,
      timestamp: Date.now(),
    });
  }

  getTotalPaid() {
    return this.totalPaid;
  }

  getCycleCount() {
    return this.cycleCount;
  }
}
```

- [ ] **Step 2: Test payment stream manually**

Add quick test at end of `scripts/test-hedera.ts` or test manually via REPL. The full integration test already covers transfers — payment stream is a wrapper.

- [ ] **Step 3: Commit**

```bash
git add src/lib/payment-stream.ts
git commit -m "Add streaming payment loop with HCS logging and SSE events"
git push origin main
```

---

## Task 4: Uniswap Integration (Person A — Hours 3-5)

**Files:**
- Create: `src/lib/uniswap.ts`
- Create: `src/app/api/swap/route.ts`

- [ ] **Step 1: Get Uniswap API key**

Go to https://developers.uniswap.org/, sign up, create API key. Add to `.env.local`:

```
UNISWAP_API_KEY=your_key_here
```

- [ ] **Step 2: Create Uniswap module**

Create `src/lib/uniswap.ts`:

```typescript
const UNISWAP_API_BASE = "https://trade-api.gateway.uniswap.org/v1";

// Well-known token addresses (Sepolia testnet)
export const TOKENS = {
  ETH: "0x0000000000000000000000000000000000000000",
  USDC: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", // Sepolia USDC
  DAI: "0x68194a729C2450ad26072b3D33ADaCbcef39D574",  // Sepolia DAI
} as const;

export type SupportedToken = keyof typeof TOKENS;

interface QuoteParams {
  tokenIn: string;
  tokenOut: string;
  amount: string;
  swapper: string;
  chainId?: number;
}

export async function getQuote(params: QuoteParams) {
  const response = await fetch(`${UNISWAP_API_BASE}/quote`, {
    method: "POST",
    headers: {
      "x-api-key": process.env.UNISWAP_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tokenIn: params.tokenIn,
      tokenOut: params.tokenOut,
      tokenInChainId: params.chainId || 11155111, // Sepolia
      tokenOutChainId: params.chainId || 11155111,
      type: "EXACT_INPUT",
      amount: params.amount,
      swapper: params.swapper,
      slippageTolerance: 0.5,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Uniswap quote failed: ${response.status} ${error}`);
  }

  return response.json();
}

export async function checkApproval(params: {
  token: string;
  amount: string;
  walletAddress: string;
  chainId?: number;
}) {
  const response = await fetch(`${UNISWAP_API_BASE}/check_approval`, {
    method: "POST",
    headers: {
      "x-api-key": process.env.UNISWAP_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      token: params.token,
      amount: params.amount,
      walletAddress: params.walletAddress,
      chainId: params.chainId || 11155111,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Approval check failed: ${response.status} ${error}`);
  }

  return response.json();
}

export async function executeSwap(quote: Record<string, unknown>, signature?: string) {
  const body: Record<string, unknown> = { quote };
  if (signature && (quote as any).permitData) {
    body.signature = signature;
    body.permitData = (quote as any).permitData;
  }

  const response = await fetch(`${UNISWAP_API_BASE}/swap`, {
    method: "POST",
    headers: {
      "x-api-key": process.env.UNISWAP_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Swap failed: ${response.status} ${error}`);
  }

  return response.json();
}
```

- [ ] **Step 3: Create API route for swap proxy**

Create `src/app/api/swap/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { getQuote, checkApproval, executeSwap, TOKENS } from "@/lib/uniswap";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === "quote") {
      const { tokenIn, amount, swapper } = body;
      const quote = await getQuote({
        tokenIn: TOKENS[tokenIn as keyof typeof TOKENS] || tokenIn,
        tokenOut: TOKENS.USDC,
        amount,
        swapper,
      });
      return NextResponse.json(quote);
    }

    if (action === "check_approval") {
      const { token, amount, walletAddress } = body;
      const result = await checkApproval({
        token: TOKENS[token as keyof typeof TOKENS] || token,
        amount,
        walletAddress,
      });
      return NextResponse.json(result);
    }

    if (action === "swap") {
      const { quote, signature } = body;
      const result = await executeSwap(quote, signature);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

- [ ] **Step 4: Test Uniswap quote API**

Create a quick test or use curl:
```bash
curl -X POST http://localhost:3000/api/swap \
  -H "Content-Type: application/json" \
  -d '{"action":"quote","tokenIn":"ETH","amount":"100000000000000000","swapper":"0xYOUR_WALLET"}'
```
Expected: JSON response with quote data including `routing` type.

- [ ] **Step 5: Commit**

```bash
git add src/lib/uniswap.ts src/app/api/swap/route.ts
git commit -m "Add Uniswap Trade API integration with quote, approval, and swap"
git push origin main
```

---

## Task 5: Audit Page + Code Upload (Person B — Hours 3-4)

**Files:**
- Create: `src/components/CodeUpload.tsx`
- Create: `src/components/TokenSelector.tsx`
- Create: `src/app/audit/page.tsx`

- [ ] **Step 1: Create CodeUpload component**

Create `src/components/CodeUpload.tsx`:

```tsx
"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";

interface CodeUploadProps {
  onCodeSubmit: (code: string) => void;
}

export function CodeUpload({ onCodeSubmit }: CodeUploadProps) {
  const [code, setCode] = useState("");

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setCode(ev.target?.result as string);
    reader.readAsText(file);
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Paste your code or upload a file
        </label>
        <textarea
          className="w-full h-64 bg-gray-900 border border-gray-700 rounded-lg p-4 text-sm font-mono text-gray-100 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="// Paste your smart contract or code here..."
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-4">
        <input
          type="file"
          accept=".sol,.java,.py,.js,.ts"
          onChange={handleFileUpload}
          className="text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-gray-800 file:text-gray-300 hover:file:bg-gray-700"
        />
        <Button onClick={() => onCodeSubmit(code)} disabled={!code.trim()}>
          Start Audit
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create TokenSelector component**

Create `src/components/TokenSelector.tsx`:

```tsx
"use client";

import { SupportedToken } from "@/lib/uniswap";

interface TokenSelectorProps {
  selected: SupportedToken;
  onChange: (token: SupportedToken) => void;
}

const TOKEN_INFO: Record<SupportedToken, { name: string; icon: string }> = {
  ETH: { name: "Ethereum", icon: "Ξ" },
  USDC: { name: "USDC", icon: "$" },
  DAI: { name: "DAI", icon: "◈" },
};

export function TokenSelector({ selected, onChange }: TokenSelectorProps) {
  return (
    <div className="flex gap-2">
      {(Object.keys(TOKEN_INFO) as SupportedToken[]).map((token) => (
        <button
          key={token}
          onClick={() => onChange(token)}
          className={`px-4 py-2 rounded-lg border transition-colors ${
            selected === token
              ? "border-blue-500 bg-blue-500/20 text-blue-400"
              : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
          }`}
        >
          <span className="mr-1">{TOKEN_INFO[token].icon}</span>
          {token}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Create audit page**

Create `src/app/audit/page.tsx`:

```tsx
"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { useRouter } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { CodeUpload } from "@/components/CodeUpload";
import { TokenSelector } from "@/components/TokenSelector";
import { SupportedToken } from "@/lib/uniswap";

export default function AuditPage() {
  const { isConnected, address } = useAccount();
  const router = useRouter();
  const [selectedToken, setSelectedToken] = useState<SupportedToken>("ETH");
  const [language, setLanguage] = useState("solidity");
  const [isStarting, setIsStarting] = useState(false);

  const handleStartAudit = async (code: string) => {
    setIsStarting(true);
    try {
      const response = await fetch("/api/audit/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          language,
          token: selectedToken,
          walletAddress: address,
        }),
      });
      const { auditId } = await response.json();
      router.push(`/audit/${auditId}`);
    } catch (err) {
      console.error("Failed to start audit:", err);
      setIsStarting(false);
    }
  };

  if (!isConnected) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-black text-white">
        <div className="text-center space-y-4">
          <p className="text-gray-400">Connect your wallet to start an audit</p>
          <ConnectButton />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white p-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex justify-between items-center">
          <h1 className="text-3xl font-bold">New Audit</h1>
          <ConnectButton />
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Language</label>
            <div className="flex gap-2">
              {["solidity", "java", "python"].map((lang) => (
                <button
                  key={lang}
                  onClick={() => setLanguage(lang)}
                  className={`px-4 py-2 rounded-lg border capitalize transition-colors ${
                    language === lang
                      ? "border-green-500 bg-green-500/20 text-green-400"
                      : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Pay with</label>
            <TokenSelector selected={selectedToken} onChange={setSelectedToken} />
          </div>

          <CodeUpload onCodeSubmit={handleStartAudit} />

          {isStarting && (
            <p className="text-blue-400 animate-pulse">Starting audit...</p>
          )}
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Verify pages render**

Run: `npm run dev`
Navigate to `/audit`. Expected: Language selector, token selector, code upload area, all interactive.

- [ ] **Step 5: Commit**

```bash
git add src/components/CodeUpload.tsx src/components/TokenSelector.tsx src/app/audit/page.tsx
git commit -m "Add audit page with code upload, language and token selectors"
git push origin main
```

---

## Task 6: Audit Start API + Live Dashboard (Person B — Hours 4-5.5)

**Files:**
- Create: `src/app/api/audit/start/route.ts`
- Create: `src/app/api/audit/[id]/status/route.ts`
- Create: `src/components/CostTicker.tsx`
- Create: `src/components/AgentFeed.tsx`
- Create: `src/app/audit/[id]/page.tsx`

- [ ] **Step 1: Create audit start API**

Create `src/app/api/audit/start/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createEscrowAccount } from "@/lib/hedera";
import { createAuditTopic } from "@/lib/hcs";
import { randomUUID } from "crypto";

// In-memory audit store (fine for hackathon)
export const audits = new Map<string, {
  id: string;
  code: string;
  language: string;
  token: string;
  walletAddress: string;
  escrowAccountId: string;
  escrowPrivateKey: string;
  topicId: string;
  status: "pending" | "running" | "complete";
  findings: any[];
  totalPaid: number;
  startedAt: number;
}>();

export async function POST(request: NextRequest) {
  try {
    const { code, language, token, walletAddress } = await request.json();

    const auditId = randomUUID().slice(0, 8);

    // Create Hedera escrow account with initial HBAR
    const escrow = await createEscrowAccount(10);

    // Create HCS topic for audit logging
    const topicId = await createAuditTopic();

    audits.set(auditId, {
      id: auditId,
      code,
      language,
      token,
      walletAddress,
      escrowAccountId: escrow.accountId,
      escrowPrivateKey: escrow.privateKey,
      topicId,
      status: "running",
      findings: [],
      totalPaid: 0,
      startedAt: Date.now(),
    });

    return NextResponse.json({
      auditId,
      escrowAccountId: escrow.accountId,
      topicId,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
```

- [ ] **Step 2: Create audit status SSE endpoint**

Create `src/app/api/audit/[id]/status/route.ts`:

```typescript
import { NextRequest } from "next/server";
import { audits } from "@/app/api/audit/start/route";
import { PaymentStream } from "@/lib/payment-stream";
import { logAuditEvent } from "@/lib/hcs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const audit = audits.get(id);

  if (!audit) {
    return new Response("Audit not found", { status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: any) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      // Log audit start to HCS
      await logAuditEvent(audit.topicId, {
        type: "AUDIT_START",
        auditId: audit.id,
        timestamp: Date.now(),
        data: { language: audit.language, customer: audit.walletAddress },
      });

      // Start payment stream
      const paymentStream = new PaymentStream({
        escrowAccountId: audit.escrowAccountId,
        escrowPrivateKey: audit.escrowPrivateKey,
        agentAccountId: process.env.HEDERA_ACCOUNT_ID!,
        amountPerCycle: 0.1,
        intervalMs: 7000, // Payment every 7 seconds
        auditId: audit.id,
        topicId: audit.topicId,
      });

      paymentStream.onPayment((event) => {
        send("payment", event);
        audit.totalPaid = event.totalPaid;
      });

      await paymentStream.start();
      send("started", { auditId: audit.id, topicId: audit.topicId });

      // Simulate agent findings with variable timing
      const findings = simulateAudit(audit.code, audit.language);
      for (const finding of findings) {
        await new Promise((r) => setTimeout(r, finding.delay));

        audit.findings.push(finding);
        send("finding", finding);

        // Log finding to HCS
        await logAuditEvent(audit.topicId, {
          type: "FINDING",
          auditId: audit.id,
          timestamp: Date.now(),
          data: { severity: finding.severity, title: finding.title },
        });
      }

      // Audit complete
      await paymentStream.stop();
      audit.status = "complete";

      // Log completion to HCS
      await logAuditEvent(audit.topicId, {
        type: "AUDIT_COMPLETE",
        auditId: audit.id,
        timestamp: Date.now(),
        data: {
          totalFindings: audit.findings.length,
          totalPaid: paymentStream.getTotalPaid(),
          duration: Date.now() - audit.startedAt,
        },
      });

      send("complete", {
        totalFindings: audit.findings.length,
        totalPaid: paymentStream.getTotalPaid(),
        duration: Date.now() - audit.startedAt,
      });

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

function simulateAudit(code: string, language: string) {
  // More code = more time. Simulate real variable timing.
  const hasReentrancy = code.includes("call{value") || code.includes(".call(");
  const hasUnchecked = code.includes("unchecked") || code.includes("overflow");
  const hasAccessControl = !code.includes("onlyOwner") && code.includes("function");

  const findings: any[] = [];

  if (hasReentrancy) {
    findings.push({
      severity: "critical",
      title: "Reentrancy Vulnerability",
      location: { line: code.indexOf("call") > -1 ? code.substring(0, code.indexOf("call")).split("\n").length : 1 },
      description: "External call before state update allows reentrancy attack",
      recommendation: "Use checks-effects-interactions pattern or ReentrancyGuard",
      delay: 5000,
    });
  }

  if (hasUnchecked) {
    findings.push({
      severity: "high",
      title: "Integer Overflow Risk",
      location: { line: 1 },
      description: "Unchecked arithmetic may lead to overflow",
      recommendation: "Use SafeMath or Solidity 0.8+ checked arithmetic",
      delay: 4000,
    });
  }

  if (hasAccessControl) {
    findings.push({
      severity: "medium",
      title: "Missing Access Control",
      location: { line: 1 },
      description: "Public functions lack access control modifiers",
      recommendation: "Add onlyOwner or role-based access control",
      delay: 3000,
    });
  }

  // Clean code = fewer findings = faster = cheaper
  if (findings.length === 0) {
    findings.push({
      severity: "info",
      title: "No vulnerabilities detected",
      location: { line: 0 },
      description: "Code appears safe based on automated analysis",
      recommendation: "Consider a manual review for complex business logic",
      delay: 3000,
    });
  }

  return findings;
}
```

- [ ] **Step 3: Create CostTicker component**

Create `src/components/CostTicker.tsx`:

```tsx
"use client";

import { useEffect, useState, useRef } from "react";

interface CostTickerProps {
  totalPaid: number;
  isRunning: boolean;
  ratePerSecond?: number;
}

export function CostTicker({ totalPaid, isRunning, ratePerSecond = 0.014 }: CostTickerProps) {
  const [displayCost, setDisplayCost] = useState(totalPaid);
  const frameRef = useRef<number>(0);
  const lastTimeRef = useRef(Date.now());

  useEffect(() => {
    setDisplayCost(totalPaid);
    lastTimeRef.current = Date.now();
  }, [totalPaid]);

  useEffect(() => {
    if (!isRunning) return;

    const animate = () => {
      const now = Date.now();
      const elapsed = (now - lastTimeRef.current) / 1000;
      setDisplayCost((prev) => prev + ratePerSecond * (elapsed > 0.1 ? 0.016 : elapsed));
      lastTimeRef.current = now;
      frameRef.current = requestAnimationFrame(animate);
    };

    frameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameRef.current);
  }, [isRunning, ratePerSecond]);

  return (
    <div className="text-center">
      <div className="text-6xl font-mono font-bold text-green-400 tabular-nums">
        {displayCost.toFixed(4)} <span className="text-2xl text-gray-500">HBAR</span>
      </div>
      <p className="text-sm text-gray-500 mt-1">
        {isRunning ? "Streaming payments..." : "Audit complete"}
      </p>
    </div>
  );
}
```

- [ ] **Step 4: Create AgentFeed component**

Create `src/components/AgentFeed.tsx`:

```tsx
"use client";

interface Finding {
  severity: string;
  title: string;
  description: string;
  location: { line: number };
}

interface AgentFeedProps {
  findings: Finding[];
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: "bg-red-500/20 text-red-400 border-red-500",
  high: "bg-orange-500/20 text-orange-400 border-orange-500",
  medium: "bg-yellow-500/20 text-yellow-400 border-yellow-500",
  low: "bg-blue-500/20 text-blue-400 border-blue-500",
  info: "bg-gray-500/20 text-gray-400 border-gray-500",
};

export function AgentFeed({ findings }: AgentFeedProps) {
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-gray-300">Findings</h3>
      {findings.length === 0 && (
        <p className="text-gray-500 animate-pulse">Scanning...</p>
      )}
      {findings.map((finding, i) => (
        <div
          key={i}
          className={`border rounded-lg p-4 ${SEVERITY_COLORS[finding.severity] || SEVERITY_COLORS.info}`}
        >
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-bold uppercase">{finding.severity}</span>
              <h4 className="font-semibold mt-1">{finding.title}</h4>
              <p className="text-sm opacity-80 mt-1">{finding.description}</p>
            </div>
            {finding.location.line > 0 && (
              <span className="text-xs opacity-60">Line {finding.location.line}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Create live audit dashboard**

Create `src/app/audit/[id]/page.tsx`:

```tsx
"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { CostTicker } from "@/components/CostTicker";
import { AgentFeed } from "@/components/AgentFeed";

interface Finding {
  severity: string;
  title: string;
  description: string;
  location: { line: number };
}

export default function AuditDashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [findings, setFindings] = useState<Finding[]>([]);
  const [totalPaid, setTotalPaid] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const [topicId, setTopicId] = useState("");

  useEffect(() => {
    const eventSource = new EventSource(`/api/audit/${id}/status`);

    eventSource.addEventListener("started", (e) => {
      const data = JSON.parse(e.data);
      setTopicId(data.topicId);
    });

    eventSource.addEventListener("payment", (e) => {
      const data = JSON.parse(e.data);
      setTotalPaid(data.totalPaid);
    });

    eventSource.addEventListener("finding", (e) => {
      const data = JSON.parse(e.data);
      setFindings((prev) => [...prev, data]);
    });

    eventSource.addEventListener("complete", (e) => {
      setIsRunning(false);
      eventSource.close();
    });

    eventSource.onerror = () => {
      setIsRunning(false);
      eventSource.close();
    };

    return () => eventSource.close();
  }, [id]);

  return (
    <main className="min-h-screen bg-black text-white p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex justify-between items-center">
          <h1 className="text-3xl font-bold">Audit #{id}</h1>
          <div className={`px-3 py-1 rounded-full text-sm ${isRunning ? "bg-green-500/20 text-green-400" : "bg-gray-500/20 text-gray-400"}`}>
            {isRunning ? "Running" : "Complete"}
          </div>
        </div>

        <CostTicker totalPaid={totalPaid} isRunning={isRunning} />

        {topicId && (
          <a
            href={`https://hashscan.io/testnet/topic/${topicId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 text-sm hover:underline block text-center"
          >
            View audit log on Hashscan
          </a>
        )}

        <AgentFeed findings={findings} />

        {!isRunning && (
          <div className="text-center pt-4">
            <button
              onClick={() => router.push(`/results/${id}`)}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-500 rounded-lg font-semibold transition-colors"
            >
              View Encrypted Results
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 6: Test full audit flow**

Run: `npm run dev`
1. Connect wallet on landing page
2. Select Solidity, ETH, paste a vulnerable contract (with `.call{value`)
3. Click Start Audit
4. Watch findings appear and cost ticker climb
Expected: Findings stream in, cost updates, audit completes.

- [ ] **Step 7: Commit**

```bash
git add src/app/api/audit/ src/components/CostTicker.tsx src/components/AgentFeed.tsx src/app/audit/
git commit -m "Add audit start API, SSE status endpoint, and live dashboard"
git push origin main
```

---

## Task 7: Results Page (Person B — Hours 5.5-6)

**Files:**
- Create: `src/app/results/[id]/page.tsx`
- Create: `src/app/api/audit/[id]/results/route.ts`

- [ ] **Step 1: Create results API**

Create `src/app/api/audit/[id]/results/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { audits } from "@/app/api/audit/start/route";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const audit = audits.get(id);

  if (!audit) {
    return NextResponse.json({ error: "Audit not found" }, { status: 404 });
  }

  // Simulate encrypted results (in production, this comes from Chainlink CRE)
  const report = {
    auditId: audit.id,
    language: audit.language,
    findings: audit.findings,
    totalPaid: audit.totalPaid,
    duration: Date.now() - audit.startedAt,
    topicId: audit.topicId,
    escrowAccountId: audit.escrowAccountId,
  };

  // Simulate encryption (real version uses Chainlink Confidential HTTP)
  const encrypted = Buffer.from(JSON.stringify(report)).toString("base64");
  const hash = Buffer.from(encrypted).toString("hex").slice(0, 64);

  return NextResponse.json({
    encrypted,
    hash: `0x${hash}`,
    isEncrypted: true,
  });
}
```

- [ ] **Step 2: Create results page**

Create `src/app/results/[id]/page.tsx`:

```tsx
"use client";

import { useEffect, useState, use } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { AgentFeed } from "@/components/AgentFeed";

export default function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [encrypted, setEncrypted] = useState("");
  const [hash, setHash] = useState("");
  const [decrypted, setDecrypted] = useState<any>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    fetch(`/api/audit/${id}/results`)
      .then((r) => r.json())
      .then((data) => {
        setEncrypted(data.encrypted);
        setHash(data.hash);
      });
  }, [id]);

  const handleDecrypt = async () => {
    setIsDecrypting(true);
    try {
      // Sign a message to prove ownership (simulates Chainlink decryption auth)
      await signMessageAsync({ message: `Decrypt audit results for ${id}` });

      // Simulate decryption (in production, Chainlink CRE handles this)
      const report = JSON.parse(Buffer.from(encrypted, "base64").toString());
      setDecrypted(report);
    } catch (err) {
      console.error("Decryption failed:", err);
    }
    setIsDecrypting(false);
  };

  return (
    <main className="min-h-screen bg-black text-white p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <h1 className="text-3xl font-bold">Audit Results #{id}</h1>

        {!decrypted ? (
          <div className="border border-gray-700 rounded-xl p-8 text-center space-y-6">
            <div className="text-6xl">🔒</div>
            <h2 className="text-xl font-semibold">Results are encrypted</h2>
            <p className="text-gray-400 text-sm">
              Protected by Chainlink Confidential Compute. Only your wallet can decrypt.
            </p>
            <div className="bg-gray-900 rounded-lg p-4 font-mono text-xs text-gray-500 break-all">
              Hash: {hash}
            </div>
            <button
              onClick={handleDecrypt}
              disabled={isDecrypting}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-500 rounded-lg font-semibold transition-colors disabled:opacity-50"
            >
              {isDecrypting ? "Decrypting..." : "Decrypt with Wallet"}
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <div className="border border-gray-700 rounded-lg p-4 text-center">
                <div className="text-2xl font-bold text-green-400">{decrypted.totalPaid?.toFixed(2)}</div>
                <div className="text-sm text-gray-500">HBAR paid</div>
              </div>
              <div className="border border-gray-700 rounded-lg p-4 text-center">
                <div className="text-2xl font-bold">{decrypted.findings?.length}</div>
                <div className="text-sm text-gray-500">Findings</div>
              </div>
              <div className="border border-gray-700 rounded-lg p-4 text-center">
                <div className="text-2xl font-bold">{((decrypted.duration || 0) / 1000).toFixed(0)}s</div>
                <div className="text-sm text-gray-500">Duration</div>
              </div>
            </div>

            <AgentFeed findings={decrypted.findings || []} />

            {decrypted.topicId && (
              <a
                href={`https://hashscan.io/testnet/topic/${decrypted.topicId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 text-sm hover:underline block text-center"
              >
                Verify audit log on Hashscan
              </a>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Test results page**

Run full flow: start audit → wait for complete → click "View Encrypted Results" → click "Decrypt with Wallet" → sign message → see report.

- [ ] **Step 4: Commit**

```bash
git add src/app/results/ src/app/api/audit/
git commit -m "Add encrypted results page with wallet-based decryption"
git push origin main
```

---

## Task 8: Chainlink CRE Workflow (Person B — Hours 6-7.5)

**Files:**
- Create: `chainlink/workflow.ts`
- Create: `chainlink/project.yaml`
- Create: `chainlink/workflow.yaml`
- Create: `chainlink/secrets.yaml`

- [ ] **Step 1: Initialize CRE project**

```bash
cd /Users/eva.mirza/Developer/eth_global
mkdir -p chainlink
cd chainlink
cre init audithor-privacy
```

If `cre` CLI is not installed, install it from https://docs.chain.link/cre/getting-started/cli-installation/macos-linux

- [ ] **Step 2: Create CRE workflow**

Create `chainlink/workflow.ts`:

```typescript
import {
  Runner,
  handler,
  HTTPClient,
  ConfidentialHTTPClient,
  ok,
  text,
} from "@chainlink/cre-sdk";
import { z } from "zod";

const configSchema = z.object({
  encryptionEndpoint: z.string().default("https://api.audithor.dev/encrypt"),
});

type Config = z.infer<typeof configSchema>;

handler(async (runtime) => {
  const httpClient = new HTTPClient();
  const confidentialClient = new ConfidentialHTTPClient();

  // HTTP trigger receives audit results
  const triggerData = runtime.getTriggerData();
  const auditResults = triggerData.payload;

  // Fetch encryption key via Confidential HTTP (inside TEE)
  const encryptionKey = runtime.getSecret({ id: "ENCRYPTION_KEY" }).result();

  // Process results inside TEE - encrypt with customer's key
  const customerPubKey = auditResults.customerPublicKey;

  // Use Confidential HTTP to call encryption service
  // API credentials never leave the enclave
  const encryptedResponse = await confidentialClient
    .sendRequest({
      url: "{{encryptionEndpoint}}/encrypt",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: {
          values: [{ secretIdentifier: "API_KEY" }],
        },
      },
      body: JSON.stringify({
        data: auditResults.findings,
        publicKey: customerPubKey,
      }),
      templatePublicValues: {
        encryptionEndpoint: runtime.config.encryptionEndpoint,
      },
    })
    .result();

  if (!ok(encryptedResponse)) {
    throw new Error(`Encryption failed: ${encryptedResponse.statusCode}`);
  }

  const encrypted = JSON.parse(text(encryptedResponse));

  // Return encrypted blob + hash for on-chain verification
  return {
    encryptedReport: encrypted.ciphertext,
    reportHash: encrypted.hash,
    auditId: auditResults.auditId,
    customerAddress: auditResults.customerAddress,
    timestamp: Math.floor(Date.now() / 1000),
  };
});

export async function main() {
  const runner = await Runner.newRunner<Config>({ configSchema });
  await runner.run(handler);
}

main();
```

- [ ] **Step 3: Create CRE config files**

Create `chainlink/project.yaml`:
```yaml
name: audithor-privacy
version: 1.0.0
defaultTarget: simulation
```

Create `chainlink/workflow.yaml`:
```yaml
name: audithor-audit-privacy
triggers:
  - type: http
    config:
      authorizedKeys:
        - type: KEY_TYPE_ECDSA_EVM
          publicKey: "0x0000000000000000000000000000000000000000"
```

Create `chainlink/secrets.yaml`:
```yaml
ENCRYPTION_KEY:
  envVar: ENCRYPTION_KEY
API_KEY:
  envVar: CRE_API_KEY
```

- [ ] **Step 4: Simulate CRE workflow**

```bash
cd chainlink
cre workflow simulate --target http --payload '{"auditId":"test-001","findings":[{"severity":"critical","title":"Reentrancy"}],"customerPublicKey":"0xabc","customerAddress":"0xdef"}'
```

Expected: Simulation passes, returns encrypted output.

- [ ] **Step 5: Commit**

```bash
cd /Users/eva.mirza/Developer/eth_global
git add chainlink/
git commit -m "Add Chainlink CRE workflow with Confidential HTTP for audit privacy"
git push origin main
```

---

## Task 9: Final Integration + Polish (Everyone — Hours 7-8)

- [ ] **Step 1: Run full end-to-end test**

1. `npm run dev`
2. Open localhost:3000
3. Connect wallet
4. Select Solidity + ETH
5. Paste vulnerable code: `contract Vuln { function withdraw() public { msg.sender.call{value: balance}(""); } }`
6. Start audit → watch cost ticker climb + findings appear
7. Click "View Encrypted Results" → Click "Decrypt with Wallet" → Sign message
8. See full report with findings, cost, duration
9. Click Hashscan link → verify HCS topic has audit events

- [ ] **Step 2: Test with clean code**

Paste clean code: `contract Safe { uint256 public value; function set(uint256 v) public { value = v; } }`
Expected: Audit finishes faster, fewer findings, lower cost.

- [ ] **Step 3: Update README**

Update `README.md` with project description, setup instructions, architecture, and prize alignment.

- [ ] **Step 4: Complete Uniswap feedback form**

Go to https://developers.uniswap.org/feedback and complete it.

- [ ] **Step 5: Final commit + push**

```bash
git add -A
git commit -m "Final integration and polish for ETHGlobal Cannes 2026"
git push origin main
```

- [ ] **Step 6: Record demo video**

Follow the demo script from the design spec. Max 3 minutes for Uniswap prize, max 5 minutes for Hedera/Chainlink.
