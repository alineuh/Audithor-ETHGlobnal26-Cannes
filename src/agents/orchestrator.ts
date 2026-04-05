// Orchestrator — runs all 3 agents and yields audit events for SSE streaming
// Flow: StaticAgent + SemanticAgent run in parallel → ValidatorAgent consolidates
import { runStaticAgent } from "./static-agent";
import { runSemanticAgent } from "./semantic-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AuditFinding, AuditEvent } from "./types";

export async function* runAudit(code: string): AsyncGenerator<AuditEvent> {
  const staticFindings: Finding[] = [];
  const semanticFindings: Finding[] = [];

  yield { type: "agent_start", agent: "static", pipeline: "smart-contract" };
  yield { type: "agent_start", agent: "semantic", pipeline: "smart-contract" };

  // Run StaticAgent and SemanticAgent concurrently, yielding findings as they arrive
  const staticGen = runStaticAgent(code);
  const semanticGen = runSemanticAgent(code);

  type AgentResult =
    | { done: false; agent: "static" | "semantic"; finding: Finding }
    | { done: true; agent: "static" | "semantic" };

  const drainStatic = async (): Promise<AgentResult> => {
    const result = await staticGen.next();
    if (result.done) return { done: true, agent: "static" };
    return { done: false, agent: "static", finding: result.value };
  };

  const drainSemantic = async (): Promise<AgentResult> => {
    const result = await semanticGen.next();
    if (result.done) return { done: true, agent: "semantic" };
    return { done: false, agent: "semantic", finding: result.value };
  };

  let staticDone = false;
  let semanticDone = false;
  const pending: Promise<AgentResult>[] = [drainStatic(), drainSemantic()];

  while (!staticDone || !semanticDone) {
    const result = await Promise.race(pending.filter((_, i) => {
      if (i === 0 && staticDone) return false;
      if (i === 1 && semanticDone) return false;
      return true;
    }));

    if (result.done) {
      if (result.agent === "static") {
        staticDone = true;
        yield { type: "agent_complete", agent: "static", count: staticFindings.length };
      } else {
        semanticDone = true;
        yield { type: "agent_complete", agent: "semantic", count: semanticFindings.length };
      }
    } else {
      if (result.agent === "static") {
        staticFindings.push(result.finding);
        yield { type: "finding", agent: "static", finding: result.finding };
        pending[0] = drainStatic();
      } else {
        semanticFindings.push(result.finding);
        yield { type: "finding", agent: "semantic", finding: result.finding };
        pending[1] = drainSemantic();
      }
    }
  }

  // Both agents done — run ValidatorAgent on combined findings
  yield { type: "agent_start", agent: "validator", pipeline: "smart-contract" };

  let validatedCount = 0;
  const taggedFindings = [
    ...staticFindings.map((f) => ({ ...f, source: "static" as const })),
    ...semanticFindings.map((f) => ({ ...f, source: "semantic" as const })),
  ];
  for await (const finding of runValidatorAgent(taggedFindings)) {
    yield { type: "validated", finding };
    validatedCount++;
  }

  yield { type: "agent_complete", agent: "validator", count: validatedCount };
}
