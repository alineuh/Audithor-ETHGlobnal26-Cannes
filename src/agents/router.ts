import { runAudit as runSmartContractAudit } from "./orchestrator";
import { runClassicAudit } from "./classic-orchestrator";
import { AuditEvent, AgentName, PipelineType } from "./types";

const SOLIDITY_PATTERNS = [
  /pragma\s+solidity/i,
  /\bcontract\s+\w+/i,
  /\bmapping\s*\(/i,
  /\baddress\s+public\b/i,
  /\binterface\s+\w+/i,
  /\blibrary\s+\w+/i,
  /\bmodifier\s+\w+/i,
];

export function detectPipeline(code: string): PipelineType {
  for (const pattern of SOLIDITY_PATTERNS) {
    if (pattern.test(code)) return "smart-contract";
  }
  return "classic";
}

export async function* runAudit(
  code: string,
  selectedAgents: AgentName[]
): AsyncGenerator<AuditEvent> {
  const pipeline = detectPipeline(code);
  if (pipeline === "smart-contract") {
    yield* runSmartContractAudit(code, selectedAgents);
  } else {
    yield* runClassicAudit(code, selectedAgents);
  }
}
