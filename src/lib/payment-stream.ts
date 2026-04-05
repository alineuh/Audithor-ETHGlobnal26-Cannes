import { transferHbar, getBalance } from "./hedera";
import { logAuditEvent } from "./hcs";

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

export interface AgentPayment {
  accountId: string;
  amount: number; // HBAR per cycle
}

export interface PaymentStreamConfig {
  escrowAccountId: string;
  escrowPrivateKey: string;
  agentAccountId: string; // fallback default recipient
  agentPayments?: AgentPayment[]; // per-agent recipients
  amountPerCycle: number; // total HBAR per cycle
  intervalMs: number;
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

type PaymentListener = (event: PaymentEvent) => void;

// ---------------------------------------------------------------------------
// PaymentStream
// ---------------------------------------------------------------------------

export class PaymentStream {
  private config: PaymentStreamConfig;
  private listeners: PaymentListener[] = [];
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private totalPaid = 0;
  private cycleCount = 0;

  constructor(config: PaymentStreamConfig) {
    this.config = config;
  }

  /** Subscribe to payment events. */
  onPayment(listener: PaymentListener): void {
    this.listeners.push(listener);
  }

  /** Start the streaming payment loop. */
  start(): void {
    if (this.intervalHandle) return; // already running

    this.intervalHandle = setInterval(async () => {
      try {
        await this.executeCycle();
      } catch (err) {
        console.error("[PaymentStream] cycle error:", err);
        this.stop();
      }
    }, this.config.intervalMs);
  }

  /** Stop the streaming payment loop and emit stream_end. */
  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }

    this.emit({
      type: "stream_end",
      amount: 0,
      totalPaid: this.totalPaid,
      escrowBalance: 0, // not queried on stop
      timestamp: Date.now(),
    });
  }

  /** Total HBAR paid so far. */
  getTotalPaid(): number {
    return this.totalPaid;
  }

  /** Number of payment cycles completed. */
  getCycleCount(): number {
    return this.cycleCount;
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  private async executeCycle(): Promise<void> {
    const {
      escrowAccountId,
      escrowPrivateKey,
      agentAccountId,
      amountPerCycle,
      auditId,
      topicId,
    } = this.config;

    // 1. Check escrow balance
    const balance = await getBalance(escrowAccountId);
    const balanceHbar = balance.toBigNumber().toNumber();

    if (balanceHbar < amountPerCycle + 0.01) {
      console.warn(
        `[PaymentStream] Insufficient funds: ${balanceHbar} HBAR (need ${amountPerCycle + 0.01})`
      );
      this.stop();
      return;
    }

    // 2. Transfer HBAR from escrow to agent(s)
    const payments = this.config.agentPayments;
    let result: { transactionId: string } = { transactionId: '' };
    if (payments && payments.length > 0) {
      // Pay each agent their share
      for (const p of payments) {
        result = await transferHbar(escrowAccountId, escrowPrivateKey, p.accountId, p.amount);
      }
    } else {
      // Fallback: single recipient
      result = await transferHbar(escrowAccountId, escrowPrivateKey, agentAccountId, amountPerCycle);
    }

    this.totalPaid += amountPerCycle;
    this.cycleCount += 1;

    // 3. Log PAYMENT event to HCS
    await logAuditEvent(topicId, {
      type: "PAYMENT",
      auditId,
      timestamp: Date.now(),
      data: {
        transactionId: result.transactionId,
        amount: amountPerCycle,
        totalPaid: this.totalPaid,
        cycleCount: this.cycleCount,
      },
    });

    // 4. Re-query balance after transfer for accurate reporting
    const updatedBalance = await getBalance(escrowAccountId);
    const updatedBalanceHbar = updatedBalance.toBigNumber().toNumber();

    // 5. Emit payment event to listeners
    this.emit({
      type: "payment",
      transactionId: result.transactionId,
      amount: amountPerCycle,
      totalPaid: this.totalPaid,
      escrowBalance: updatedBalanceHbar,
      timestamp: Date.now(),
    });
  }

  private emit(event: PaymentEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("[PaymentStream] listener error:", err);
      }
    }
  }
}
