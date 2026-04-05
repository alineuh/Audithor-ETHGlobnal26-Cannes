// ClassicCodeOrchestrator — sequential pipeline for non-Solidity code
// Flow: InjectionAgent → AuthAgent → CryptoAgent → DataLeakAgent → ValidatorAgent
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

export async function* runClassicAudit(code: string): AsyncGenerator<AuditEvent> {
  const allFindings: Array<Finding & { source: AgentName }> = [];

  for (const { name, run } of AGENTS) {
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
