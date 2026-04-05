// ClassicCodeOrchestrator — sequential pipeline for non-Solidity code
// Flow: selected agents in order → ValidatorAgent
import { runInjectionAgent } from "./injection-agent";
import { runAuthAgent } from "./auth-agent";
import { runCryptoAgent } from "./crypto-agent";
import { runDataLeakAgent } from "./data-leak-agent";
import { runValidatorAgent } from "./validator-agent";
import { Finding, AgentName, AuditEvent } from "./types";

type ClassicAgentName = "injection" | "auth" | "crypto" | "data-leak";

const AGENTS: Array<{ name: ClassicAgentName; run: (code: string) => AsyncGenerator<Finding> }> = [
  { name: "injection", run: runInjectionAgent },
  { name: "auth", run: runAuthAgent },
  { name: "crypto", run: runCryptoAgent },
  { name: "data-leak", run: runDataLeakAgent },
];

export async function* runClassicAudit(
  code: string,
  selectedAgents: AgentName[] = ["injection", "auth", "crypto", "data-leak"]
): AsyncGenerator<AuditEvent> {
  const allFindings: Array<Finding & { source: AgentName }> = [];
  const activeAgents = AGENTS.filter((a) => selectedAgents.includes(a.name));

  for (const { name, run } of activeAgents) {
    yield { type: "agent_start", agent: name, pipeline: "classic" };
    let count = 0;

    for await (const finding of run(code)) {
      allFindings.push({ ...finding, source: name });
      yield { type: "finding", agent: name, finding };
      count++;
    }

    yield { type: "agent_complete", agent: name, count };
  }

  yield { type: "agent_start", agent: "validator", pipeline: "classic" };
  let validatedCount = 0;

  for await (const finding of runValidatorAgent(allFindings)) {
    yield { type: "validated", finding };
    validatedCount++;
  }

  yield { type: "agent_complete", agent: "validator", count: validatedCount };
}
