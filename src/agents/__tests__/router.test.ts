import { describe, it, expect, vi } from "vitest";

// Mock the orchestrator and classic-orchestrator to avoid API client
// instantiation at module load time (agents instantiate OpenAI/Groq clients
// as top-level singletons which throw without real API keys).
vi.mock("../orchestrator", () => ({
  runAudit: async function* () {},
}));

vi.mock("../classic-orchestrator", () => ({
  runClassicAudit: async function* () {},
}));

import { detectPipeline } from "../router";

describe("detectPipeline", () => {
  it("detects Solidity by pragma", () => {
    const code = `pragma solidity ^0.8.0;\ncontract Token {}`;
    expect(detectPipeline(code)).toBe("smart-contract");
  });

  it("detects Solidity by contract keyword", () => {
    const code = `contract MyToken is ERC20 {\n  mapping(address => uint) balances;\n}`;
    expect(detectPipeline(code)).toBe("smart-contract");
  });

  it("detects Solidity by mapping", () => {
    const code = `mapping(address => uint256) public balances;`;
    expect(detectPipeline(code)).toBe("smart-contract");
  });

  it("classifies TypeScript as classic", () => {
    const code = `import express from 'express';\nconst app = express();\napp.get('/', (req, res) => res.send('ok'));`;
    expect(detectPipeline(code)).toBe("classic");
  });

  it("classifies Python as classic", () => {
    const code = `from flask import Flask\napp = Flask(__name__)\n@app.route('/')\ndef index(): return 'ok'`;
    expect(detectPipeline(code)).toBe("classic");
  });

  it("classifies empty string as classic", () => {
    expect(detectPipeline("")).toBe("classic");
  });
});
