import { NextRequest, NextResponse } from "next/server";
import { audits } from "@/app/api/audit/start/route";
import { triggerCREWorkflow } from "@/lib/chainlink-cre";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const audit = audits.get(id);
  if (!audit) {
    return NextResponse.json({ error: "Audit not found" }, { status: 404 });
  }

  const report = {
    auditId: audit.id,
    language: audit.language,
    findings: audit.findings,
    totalPaid: audit.totalPaid,
    duration: Math.round((Date.now() - audit.startedAt) / 1000),
    topicId: audit.topicId,
    escrowAccountId: audit.escrowAccountId,
  };

  const { encrypted, hash } = await triggerCREWorkflow({
    auditId: audit.id,
    findings: audit.findings,
    customerPublicKey: audit.walletAddress,
    customerAddress: audit.walletAddress,
  });

  return NextResponse.json({
    encrypted,
    hash,
    isEncrypted: true,
    auditId: audit.id,
    customerAddress: audit.walletAddress,
    meta: {
      totalPaid: report.totalPaid,
      duration: report.duration,
      topicId: report.topicId,
      findingsCount: report.findings.length,
    },
  });
}
