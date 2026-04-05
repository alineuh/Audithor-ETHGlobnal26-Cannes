export type AgentName =
  | "static"
  | "semantic"
  | "validator"
  | "injection"
  | "auth"
  | "crypto"
  | "data-leak";

export type PipelineType = "smart-contract" | "classic";

export interface Finding {
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  location: { line: number; file?: string };
  description: string;
  recommendation: string;
}

export interface AuditFinding extends Finding {
  agent: AgentName;
  confirmed?: boolean;
  validatorNote?: string;
}

export type AuditEvent =
  | { type: "agent_start"; agent: AgentName; pipeline: PipelineType }
  | { type: "finding"; agent: AgentName; finding: Finding }
  | { type: "validated"; finding: AuditFinding }
  | { type: "agent_complete"; agent: AgentName; count: number };

export interface AgentMeta {
  id: AgentName;
  label: string;
  description: string;
  bestFor: string[];
  ratePerSecond: number; // HBAR
  pipeline: PipelineType;
  accountId?: string; // Hedera account to receive payments
}
