import { audits } from "../../start/route";
import { logAuditEvent } from "@/lib/hcs";
import { PaymentStream } from "@/lib/payment-stream";
import { AGENT_REGISTRY } from "@/agents/agent-registry";
import type { AgentName } from "@/agents/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

        // 1. Log AUDIT_START to HCS
        await logAuditEvent(audit.topicId, {
          type: "AUDIT_START",
          auditId: id,
          timestamp: Date.now(),
          data: { language: audit.language, agents: audit.selectedAgents },
        });

        send("started", { auditId: id, topicId: audit.topicId });

        // 2. Start PaymentStream — rate based on selected agents
        const selectedAgents = (audit.selectedAgents ?? []) as AgentName[];
        const ratePerSecond = selectedAgents.reduce((sum, id) => {
          const agent = AGENT_REGISTRY.find(a => a.id === id);
          return sum + (agent?.ratePerSecond ?? 0);
        }, 0);
        const intervalMs = 5000;
        const amountPerCycle = Math.max(0.01, ratePerSecond * (intervalMs / 1000));

        // Build per-agent payment distribution
        const agentPayments = selectedAgents.map(agentId => {
          const meta = AGENT_REGISTRY.find(a => a.id === agentId);
          const perCycleAmount = (meta?.ratePerSecond ?? 0) * (intervalMs / 1000);
          return {
            accountId: meta?.accountId ?? process.env.HEDERA_ACCOUNT_ID!,
            amount: perCycleAmount,
          };
        }).filter(p => p.amount > 0);

        const paymentStream = new PaymentStream({
          escrowAccountId: audit.escrowAccountId,
          escrowPrivateKey: audit.escrowPrivateKey,
          agentAccountId: process.env.HEDERA_ACCOUNT_ID!,
          agentPayments,
          amountPerCycle,
          intervalMs,
          auditId: id,
          topicId: audit.topicId,
        });

        paymentStream.onPayment((paymentEvent) => {
          audit.totalPaid = paymentEvent.totalPaid;
          try {
            send("payment", paymentEvent);
          } catch {
            // stream may be closed
          }
        });

        paymentStream.start();

        // 3. Run real agents via orchestrator (dynamic import to avoid API key errors at build time)
        const { runAudit } = await import("@/agents/router");

        for await (const event of runAudit(audit.code, selectedAgents)) {
          switch (event.type) {
            case "agent_start":
              send("agent_start", { agent: event.agent, pipeline: event.pipeline });
              break;

            case "finding":
              audit.findings.push(event.finding);
              send("finding", {
                agent: event.agent,
                severity: event.finding.severity,
                title: event.finding.title,
                line: event.finding.location?.line ?? 0,
                description: event.finding.description,
                recommendation: event.finding.recommendation,
              });

              // Log finding to HCS (severity only — details are private)
              await logAuditEvent(audit.topicId, {
                type: "FINDING",
                auditId: id,
                timestamp: Date.now(),
                data: { severity: event.finding.severity, agent: event.agent },
              });
              break;

            case "validated":
              audit.findings.push(event.finding);
              send("finding", {
                agent: "validator",
                severity: event.finding.severity,
                title: event.finding.title,
                line: event.finding.location?.line ?? 0,
                description: event.finding.description,
                recommendation: event.finding.recommendation,
                confirmed: event.finding.confirmed,
                validatorNote: event.finding.validatorNote,
              });
              break;

            case "agent_complete":
              send("agent_complete", { agent: event.agent, count: event.count });
              break;
          }
        }

        // 4. Stop payment stream
        paymentStream.stop();

        // 5. Log AUDIT_COMPLETE to HCS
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
