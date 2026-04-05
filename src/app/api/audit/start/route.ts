import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createEscrowAccount } from "@/lib/hedera";
import { createAuditTopic } from "@/lib/hcs";

// ---------------------------------------------------------------------------
// In-memory audit store (fine for hackathon)
// ---------------------------------------------------------------------------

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
  selectedAgents: string[];
}

export const audits = new Map<string, AuditRecord>();

// ---------------------------------------------------------------------------
// POST /api/audit/start
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  try {
    const { code, language, token, walletAddress, selectedAgents = [] } = await req.json();

    if (!code || !language || !token || !walletAddress) {
      return NextResponse.json(
        { error: "Missing required fields: code, language, token, walletAddress" },
        { status: 400 }
      );
    }

    // Create Hedera escrow account with 10 HBAR
    const escrow = await createEscrowAccount(10);

    // Create HCS topic for audit log
    const topicId = await createAuditTopic();

    // Generate short audit ID
    const auditId = randomUUID().slice(0, 8);

    // Store audit state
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
      selectedAgents,
    };

    audits.set(auditId, audit);

    return NextResponse.json({
      auditId,
      escrowAccountId: escrow.accountId,
      topicId,
    });
  } catch (error) {
    console.error("[audit/start] Error:", error);
    return NextResponse.json(
      { error: "Failed to start audit" },
      { status: 500 }
    );
  }
}
