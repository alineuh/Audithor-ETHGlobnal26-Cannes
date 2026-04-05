// Orchestrator — smart-contract pipeline
// Runs selected agents (static and/or semantic) in parallel, then ValidatorAgent
import { runStaticAgent } from "./static-agent";
import { runSemanticAgent } from "./semantic-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AgentName, AuditEvent } from "./types";

export async function* runAudit(
  code: string,
  selectedAgents: AgentName[]
): AsyncGenerator<AuditEvent> {
  const runStatic = selectedAgents.includes("static");
  const runSemantic = selectedAgents.includes("semantic");

  const staticFindings: Finding[] = [];
  const semanticFindings: Finding[] = [];

  if (runStatic) yield { type: "agent_start", agent: "static", pipeline: "smart-contract" };
  if (runSemantic) yield { type: "agent_start", agent: "semantic", pipeline: "smart-contract" };

  if (runStatic && runSemantic) {
    // Run both concurrently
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
      const result = await Promise.race(
        pending.filter((_, i) => {
          if (i === 0 && staticDone) return false;
          if (i === 1 && semanticDone) return false;
          return true;
        })
      );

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
  } else if (runStatic) {
    for await (const finding of runStaticAgent(code)) {
      staticFindings.push(finding);
      yield { type: "finding", agent: "static", finding };
    }
    yield { type: "agent_complete", agent: "static", count: staticFindings.length };
  } else if (runSemantic) {
    for await (const finding of runSemanticAgent(code)) {
      semanticFindings.push(finding);
      yield { type: "finding", agent: "semantic", finding };
    }
    yield { type: "agent_complete", agent: "semantic", count: semanticFindings.length };
  }
  // if neither: fall through to validator (which early-exits on empty findings)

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
