import { audits } from "../../start/route";
import { logAuditEvent } from "@/lib/hcs";
import { PaymentStream } from "@/lib/payment-stream";
import { runAudit } from "@/agents/router";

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
          data: { language: audit.language },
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

        // 4. Run 3-agent audit pipeline: StaticAgent (DeepSeek) + SemanticAgent (Gemini)
        //    in parallel, then ValidatorAgent (Groq/Llama) consolidates findings via SSE
        for await (const event of runAudit(audit.code, audit.selectedAgents)) {
          if (event.type === "agent_start") {
            send("agent_status", { agent: event.agent, status: "running" });
          } else if (event.type === "agent_complete") {
            send("agent_status", { agent: event.agent, status: "complete", count: event.count });
          } else if (event.type === "finding") {
            const { finding } = event;
            audit.findings.push(finding);
            send("finding", {
              severity: finding.severity,
              title: finding.title,
              description: finding.description,
              location: finding.location,
              recommendation: finding.recommendation,
              agent: event.agent,
            });
            await logAuditEvent(audit.topicId, {
              type: "FINDING",
              auditId: id,
              timestamp: Date.now(),
              data: { severity: finding.severity, title: finding.title, location: finding.location, agent: event.agent },
            });
          } else if (event.type === "validated") {
            const { finding } = event;
            send("validated", {
              severity: finding.severity,
              title: finding.title,
              description: finding.description,
              location: finding.location,
              recommendation: finding.recommendation,
              confirmed: finding.confirmed,
              validatorNote: finding.validatorNote,
            });
          }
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
