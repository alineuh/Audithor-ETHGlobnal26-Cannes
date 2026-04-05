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

  // Phase 1: Initial scan (always runs)
  findings.push({
    severity: "info",
    title: "Initializing static analysis engine",
    location: { line: 1 },
    description: "Loading vulnerability patterns database and scanning contract structure.",
    recommendation: "",
    delay: 8000,
  });

  // Phase 2: Dependency analysis
  if (code.includes("import") || code.includes("pragma")) {
    findings.push({
      severity: "info",
      title: "Analyzing dependencies and compiler version",
      location: { line: 1 },
      description: "Checking imported libraries and Solidity compiler compatibility.",
      recommendation: "Use the latest stable Solidity version for security patches.",
      delay: 10000,
    });
  }

  // Phase 3: Critical vulnerabilities
  if (code.includes("call{value") || code.includes(".call(")) {
    findings.push({
      severity: "critical",
      title: "Reentrancy Vulnerability Detected",
      location: { line: code.split("\n").findIndex((l) => l.includes("call")) + 1 },
      description:
        "External call detected before state update. An attacker could re-enter the function and drain funds. This is the #1 cause of DeFi exploits.",
      recommendation:
        "Apply the checks-effects-interactions pattern or use OpenZeppelin ReentrancyGuard.",
      delay: 12000,
    });
  }

  // Phase 4: Arithmetic checks
  if (code.includes("unchecked") || code.includes("overflow")) {
    findings.push({
      severity: "high",
      title: "Integer Overflow/Underflow Risk",
      location: { line: code.split("\n").findIndex((l) => l.includes("unchecked") || l.includes("overflow")) + 1 },
      description:
        "Unchecked arithmetic block detected. Operations inside may silently overflow or underflow, leading to incorrect balances.",
      recommendation:
        "Remove unchecked block or add explicit bounds checking. Use SafeMath for Solidity <0.8.",
      delay: 10000,
    });
  }

  // Phase 5: Access control
  if (code.includes("function") && !code.includes("onlyOwner")) {
    findings.push({
      severity: "medium",
      title: "Missing Access Control on Public Functions",
      location: { line: code.split("\n").findIndex((l) => l.includes("function")) + 1 },
      description:
        "Public/external functions lack access control modifiers. Any address can call sensitive operations including fund transfers.",
      recommendation:
        "Add onlyOwner, role-based access control (OpenZeppelin AccessControl), or multi-sig requirements.",
      delay: 8000,
    });
  }

  // Phase 6: Gas optimization scan
  if (code.includes("mapping") || code.includes("storage")) {
    findings.push({
      severity: "low",
      title: "Gas Optimization Opportunity",
      location: { line: 1 },
      description: "Storage layout could be optimized to reduce gas costs. Consider packing variables.",
      recommendation: "Group smaller variables together and use uint128/uint96 where possible.",
      delay: 7000,
    });
  }

  // Phase 7: Final report generation
  findings.push({
    severity: "info",
    title: "Generating final audit report",
    location: { line: 1 },
    description: "Compiling findings, calculating risk score, and preparing encrypted report.",
    recommendation: "",
    delay: 5000,
  });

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
