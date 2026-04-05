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
