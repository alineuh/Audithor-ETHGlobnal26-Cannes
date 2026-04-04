import { audits } from "../../start/route";
import { logAuditEvent } from "@/lib/hcs";
import { PaymentStream } from "@/lib/payment-stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// Simulated audit findings
// ---------------------------------------------------------------------------

interface Finding {
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  location: { line: number };
  description: string;
  recommendation: string;
  delay: number;
}

function simulateAudit(code: string): Finding[] {
  const findings: Finding[] = [];

  if (code.includes("call{value") || code.includes(".call(")) {
    findings.push({
      severity: "critical",
      title: "Reentrancy Vulnerability",
      location: { line: code.split("\n").findIndex((l) => l.includes("call")) + 1 },
      description:
        "External call detected before state update. An attacker could re-enter the function and drain funds.",
      recommendation:
        "Apply the checks-effects-interactions pattern or use a reentrancy guard.",
      delay: 5000,
    });
  }

  if (code.includes("unchecked") || code.includes("overflow")) {
    findings.push({
      severity: "high",
      title: "Integer Overflow Risk",
      location: { line: code.split("\n").findIndex((l) => l.includes("unchecked") || l.includes("overflow")) + 1 },
      description:
        "Unchecked arithmetic detected which could lead to integer overflow/underflow.",
      recommendation:
        "Use SafeMath or Solidity >=0.8 built-in overflow checks.",
      delay: 4000,
    });
  }

  if (code.includes("function") && !code.includes("onlyOwner")) {
    findings.push({
      severity: "medium",
      title: "Missing Access Control",
      location: { line: code.split("\n").findIndex((l) => l.includes("function")) + 1 },
      description:
        "Public/external functions lack access control modifiers, allowing anyone to call sensitive operations.",
      recommendation:
        "Add onlyOwner or role-based access control modifiers to sensitive functions.",
      delay: 3000,
    });
  }

  if (findings.length === 0) {
    findings.push({
      severity: "info",
      title: "No vulnerabilities detected",
      location: { line: 1 },
      description: "Static analysis did not detect any common vulnerability patterns in this code.",
      recommendation: "Consider a manual review for logic-specific issues.",
      delay: 3000,
    });
  }

  return findings;
}

// ---------------------------------------------------------------------------
// GET /api/audit/[id]/status — Server-Sent Events
// ---------------------------------------------------------------------------

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const audit = audits.get(id);

  if (!audit) {
    return new Response(JSON.stringify({ error: "Audit not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        // Mark audit as running
        audit.status = "running";

        // 1. Log AUDIT_START to HCS (no customer address — privacy)
        await logAuditEvent(audit.topicId, {
          type: "AUDIT_START",
          auditId: id,
          timestamp: Date.now(),
          data: { language: audit.language, agent: "solidity-auditor" },
        });

        send("started", { auditId: id, topicId: audit.topicId });

        // 2. Start PaymentStream
        const paymentStream = new PaymentStream({
          escrowAccountId: audit.escrowAccountId,
          escrowPrivateKey: audit.escrowPrivateKey,
          agentAccountId: process.env.HEDERA_ACCOUNT_ID!,
          amountPerCycle: 0.1,
          intervalMs: 7000,
          auditId: id,
          topicId: audit.topicId,
        });

        // 3. Subscribe to payment events
        paymentStream.onPayment((paymentEvent) => {
          audit.totalPaid = paymentEvent.totalPaid;
          try {
            send("payment", paymentEvent);
          } catch {
            // stream may be closed
          }
        });

        paymentStream.start();

        // 4. Simulate audit findings with variable timing
        const findings = simulateAudit(audit.code);

        for (const finding of findings) {
          await new Promise((resolve) => setTimeout(resolve, finding.delay));

          audit.findings.push(finding);

          // Send finding as SSE event
          send("finding", {
            severity: finding.severity,
            title: finding.title,
            description: finding.description,
            location: finding.location,
            recommendation: finding.recommendation,
          });

          // Log finding to HCS (severity only — no vulnerability details on public ledger)
          await logAuditEvent(audit.topicId, {
            type: "FINDING",
            auditId: id,
            timestamp: Date.now(),
            data: {
              severity: finding.severity,
              // title, description, location are PRIVATE — only sent via Chainlink CRE
            },
          });
        }

        // 5. Stop payment stream
        paymentStream.stop();

        // 6. Log AUDIT_COMPLETE to HCS
        await logAuditEvent(audit.topicId, {
          type: "AUDIT_COMPLETE",
          auditId: id,
          timestamp: Date.now(),
          data: {
            findingsCount: audit.findings.length,
            totalPaid: audit.totalPaid,
          },
        });

        audit.status = "complete";

        send("complete", {
          totalPaid: audit.totalPaid,
          findingsCount: audit.findings.length,
        });

        controller.close();
      } catch (error) {
        console.error("[audit/status] SSE error:", error);
        try {
          send("error", { message: "Audit stream encountered an error" });
          controller.close();
        } catch {
          // stream already closed
        }
      }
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
