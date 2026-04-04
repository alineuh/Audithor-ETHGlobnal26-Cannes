/**
 * Integration test for Hedera escrow flows.
 *
 * Usage:
 *   npx tsx scripts/test-hedera.ts
 *
 * Requires HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY in .env.local
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import {
  getHederaClient,
  getBalance,
  createEscrowAccount,
  transferHbar,
  refundEscrow,
} from "../src/lib/hedera";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const txIds: string[] = [];

  // ---- 1. Operator balance ---------------------------------------------------
  const client = getHederaClient();
  const operatorId = process.env.HEDERA_ACCOUNT_ID!;

  const operatorBalance = await getBalance(operatorId);
  console.log(`Operator ${operatorId} balance: ${operatorBalance.toString()}`);

  // ---- 2. Create escrow account with 5 HBAR ---------------------------------
  console.log("\nCreating escrow account with 5 HBAR...");
  const escrow = await createEscrowAccount(5);
  console.log(`Escrow account created: ${escrow.accountId}`);

  const escrowInitialBalance = await getBalance(escrow.accountId);
  console.log(`Escrow initial balance: ${escrowInitialBalance.toString()}`);

  // ---- 3. Three micro-payments of 0.1 HBAR with 3s delays -------------------
  console.log("\nRunning 3 micro-payments of 0.1 HBAR from escrow to operator...");
  for (let i = 1; i <= 3; i++) {
    if (i > 1) {
      console.log("  Waiting 3 seconds...");
      await sleep(3000);
    }

    const result = await transferHbar(
      escrow.accountId,
      escrow.privateKey,
      operatorId,
      0.1
    );
    txIds.push(result.transactionId);
    console.log(
      `  Payment ${i}: txId=${result.transactionId}  status=${result.status}`
    );
  }

  // ---- 4. Check escrow balance -----------------------------------------------
  const escrowMidBalance = await getBalance(escrow.accountId);
  console.log(`\nEscrow balance after payments: ${escrowMidBalance.toString()}`);

  // ---- 5. Refund remaining balance to operator -------------------------------
  const remainingHbar = escrowMidBalance.toBigNumber().toNumber();
  console.log(`\nRefunding ${remainingHbar} HBAR from escrow to operator...`);

  const refundResult = await refundEscrow(
    escrow.accountId,
    escrow.privateKey,
    operatorId,
    remainingHbar
  );
  txIds.push(refundResult.transactionId);
  console.log(
    `Refund: txId=${refundResult.transactionId}  status=${refundResult.status}`
  );

  const escrowFinalBalance = await getBalance(escrow.accountId);
  console.log(`Escrow final balance: ${escrowFinalBalance.toString()}`);

  // ---- 6. Summary ------------------------------------------------------------
  console.log("\n=== Transaction IDs (verify on https://hashscan.io/testnet) ===");
  txIds.forEach((id, i) => console.log(`  ${i + 1}. ${id}`));
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
