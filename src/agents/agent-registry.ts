import { AgentMeta, AgentName } from "./types";

export const AGENT_REGISTRY: AgentMeta[] = [
  {
    id: "static",
    label: "Vulnerability Scanner",
    description: "Reentrancy, overflow, access control, timestamp dependence, self-destruct",
    bestFor: ["Solidity", "smart contracts"],
    ratePerSecond: 0.05,
    pipeline: "smart-contract",
    accountId: "0.0.8469235",
  },
  {
    id: "semantic",
    label: "Semantic Analyzer",
    description: "Deep DeFi analysis: flash loans, oracle manipulation, MEV, governance attacks",
    bestFor: ["DeFi protocols", "complex contracts"],
    ratePerSecond: 0.08,
    pipeline: "smart-contract",
    accountId: "0.0.8511197",
  },
  {
    id: "injection",
    label: "Injection Scanner",
    description: "SQL injection, XSS, command injection, SSRF, path traversal",
    bestFor: ["web APIs", "backend services"],
    ratePerSecond: 0.04,
    pipeline: "classic",
  },
  {
    id: "auth",
    label: "Auth Analyzer",
    description: "JWT flaws, IDOR, broken access control, OAuth/OIDC, session management",
    bestFor: ["auth systems", "user-facing APIs"],
    ratePerSecond: 0.06,
    pipeline: "classic",
  },
  {
    id: "crypto",
    label: "Crypto Scanner",
    description: "Hardcoded secrets, weak hashing, insecure PRNG, weak encryption, TLS issues",
    bestFor: ["any codebase with secrets or encryption"],
    ratePerSecond: 0.04,
    pipeline: "classic",
  },
  {
    id: "data-leak",
    label: "Data Leak Detector",
    description: "Sensitive data in logs, CORS, info disclosure, insecure storage, cache headers",
    bestFor: ["APIs handling PII or financial data"],
    ratePerSecond: 0.05,
    pipeline: "classic",
  },
];

export const AUDIT_PACKS: Array<{ id: string; label: string; agents: AgentName[] }> = [
  { id: "quick",    label: "Quick Scan",  agents: ["injection", "crypto"] },
  { id: "standard", label: "Standard",   agents: ["injection", "auth", "crypto", "data-leak"] },
  { id: "full",     label: "Full Audit", agents: ["static", "semantic", "injection", "auth", "crypto", "data-leak"] },
  { id: "custom",   label: "Custom",     agents: [] },
];

export const VALID_AGENT_IDS = new Set<AgentName>(AGENT_REGISTRY.map((a) => a.id));
