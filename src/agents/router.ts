import { runAudit as runSmartContractAudit } from "./orchestrator";
import { runClassicAudit } from "./classic-orchestrator";
import { AuditEvent, PipelineType } from "./types";

const SOLIDITY_PATTERNS = [
  /pragma\s+solidity/,
  /\bcontract\s+\w+/,
  /\bmapping\s*\(/,
  /\baddress\s+public\b/,
];

export function detectPipeline(code: string): PipelineType {
  for (const pattern of SOLIDITY_PATTERNS) {
    if (pattern.test(code)) return "smart-contract";
  }
  return "classic";
}

export async function* runAudit(code: string): AsyncGenerator<AuditEvent> {
  const pipeline = detectPipeline(code);
  if (pipeline === "smart-contract") {
    yield* runSmartContractAudit(code);
  } else {
    yield* runClassicAudit(code);
  }
}
