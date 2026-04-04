# AudiThor

**AI-powered security audits. Pay only for what you consume.**

AudiThor is a cybersecurity audit platform where AI agents scan your code for vulnerabilities and are paid via real-time streaming micro-payments on Hedera. Safe code = less time = less cost. Vulnerable code = more time = more cost.

## How It Works

1. **Connect Wallet** — Connect with any EVM wallet via RainbowKit
2. **Pay in Any Token** — Select ETH, DAI, or USDC. Uniswap API swaps to USDC automatically
3. **Stream Payments** — HBAR micro-payments stream to audit agents every 7 seconds on Hedera testnet
4. **Watch Live** — Real-time dashboard shows findings appearing and cost climbing
5. **Encrypted Results** — Chainlink CRE Confidential HTTP encrypts results; only your wallet can decrypt
6. **Verifiable** — Every payment and finding is logged to Hedera Consensus Service (HCS), verifiable on Hashscan

## Architecture

```
User connects wallet → pays in any token
  → Uniswap API swaps to USDC
    → HBAR deposited in Hedera escrow
      → x402-style micro-payments stream to agents (every 7s)
        → Agents scan code, report findings
          → HCS logs every event (immutable audit trail)
            → Chainlink CRE encrypts results (zero-trust)
              → Unused HBAR refunded from escrow
```

## Prize Tracks

| Prize | Amount | Integration |
|-------|--------|-------------|
| **Uniswap Foundation** | $10,000 | Uniswap Trade API for token swaps |
| **Hedera — AI & Agentic Payments** | $6,000 | x402-style streaming payments via HTS |
| **Hedera — No Solidity Allowed** | $3,000 | HTS + HCS (2 native Hedera services, no smart contracts) |
| **Chainlink — Best CRE Workflow** | $4,000 | CRE workflow orchestrating audit pipeline |
| **Chainlink — Privacy Standard** | $2,000 | Confidential HTTP for encrypted results |

## Tech Stack

- **Frontend:** Next.js 14, React, TypeScript, TailwindCSS, shadcn/ui
- **Wallet:** RainbowKit, wagmi, viem
- **Token Swap:** Uniswap Trade API (REST)
- **Payments:** Hedera SDK (`@hashgraph/sdk`), x402 payment pattern
- **Audit Logging:** Hedera Consensus Service (HCS)
- **Privacy:** Chainlink CRE SDK, Confidential HTTP
- **AI Agents:** LLM-powered vulnerability analysis

## Setup

```bash
# Clone
git clone https://github.com/KronoScan/kronos.git
cd kronos

# Install dependencies
npm install

# Configure environment
cp .env.example .env.local
# Fill in your keys:
# - NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID (from cloud.walletconnect.com)
# - UNISWAP_API_KEY (from developers.uniswap.org)
# - HEDERA_ACCOUNT_ID (from portal.hedera.com)
# - HEDERA_PRIVATE_KEY (ECDSA key from Hedera portal)

# Run
npm run dev
```

## Payment Flow

1. User selects payment token (ETH/DAI/USDC)
2. Uniswap API quotes best route → swaps to USDC
3. HBAR deposited into Hedera escrow account
4. Every 7 seconds during audit: `TransferTransaction` from escrow → agent
5. Each payment logged to HCS topic (immutable on-chain proof)
6. Audit completes → remaining HBAR refunded to customer
7. Results encrypted via Chainlink CRE → only customer wallet can decrypt

## Verify on Hashscan

Every audit creates a public HCS topic. Visit the Hashscan link shown in the dashboard to verify:
- Audit start/complete events
- Every vulnerability finding
- Every payment transaction

https://hashscan.io/testnet

## Team

Built at ETHGlobal Cannes 2026
