import { config } from "dotenv";
config({ path: ".env.local" });

import { runAudit } from "../src/agents/router";

const SOLIDITY_CODE = `
pragma solidity ^0.8.0;

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract ThorFiGovernance {

    IERC20 public immutable thorToken;
    address public immutable lendingPool;

    uint256 public constant PROPOSAL_THRESHOLD = 10_000e18;
    uint256 public constant QUORUM = 100_000e18;
    uint256 public constant VOTING_PERIOD = 3 days;
    uint256 public proposalCount;

    enum ProposalState { Active, Defeated, Succeeded, Executed, Cancelled }

    struct Proposal {
        address proposer;
        address target;
        bytes callData;
        uint256 votesFor;
        uint256 votesAgainst;
        uint256 startTime;
        uint256 endTime;
        bool executed;
        bool cancelled;
    }

    mapping(uint256 => Proposal) public proposals;
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    event ProposalCreated(uint256 indexed id, address proposer, address target);
    event Voted(uint256 indexed id, address voter, bool support, uint256 weight);
    event ProposalExecuted(uint256 indexed id);
    event ProposalCancelled(uint256 indexed id);

    constructor(address _thorToken, address _lendingPool) {
        thorToken = IERC20(_thorToken);
        lendingPool = _lendingPool;
    }

    function propose(address target, bytes calldata callData) external returns (uint256) {
        require(thorToken.balanceOf(msg.sender) >= PROPOSAL_THRESHOLD, "Below threshold");
        uint256 id = proposalCount++;
        proposals[id] = Proposal({
            proposer: msg.sender,
            target: target,
            callData: callData,
            votesFor: 0,
            votesAgainst: 0,
            startTime: block.timestamp,
            endTime: block.timestamp + VOTING_PERIOD,
            executed: false,
            cancelled: false
        });
        emit ProposalCreated(id, msg.sender, target);
        return id;
    }

    function vote(uint256 proposalId, bool support) external {
        Proposal storage p = proposals[proposalId];
        require(block.timestamp >= p.startTime, "Not started");
        require(block.timestamp <= p.endTime, "Voting ended");
        require(!hasVoted[proposalId][msg.sender], "Already voted");
        uint256 weight = thorToken.balanceOf(msg.sender);
        require(weight > 0, "No voting power");
        hasVoted[proposalId][msg.sender] = true;
        if (support) { p.votesFor += weight; } else { p.votesAgainst += weight; }
        emit Voted(proposalId, msg.sender, support, weight);
    }

    function execute(uint256 proposalId) external {
        Proposal storage p = proposals[proposalId];
        require(!p.executed, "Already executed");
        require(!p.cancelled, "Cancelled");
        require(block.timestamp > p.endTime, "Voting active");
        require(p.votesFor > p.votesAgainst, "Defeated");
        require(p.votesFor >= QUORUM, "Quorum not reached");
        p.executed = true;
        (bool success,) = p.target.call(p.callData);
        require(success, "Execution failed");
        emit ProposalExecuted(proposalId);
    }

    function cancel(uint256 proposalId) external {
        Proposal storage p = proposals[proposalId];
        require(!p.executed, "Already executed");
        if (thorToken.balanceOf(p.proposer) < PROPOSAL_THRESHOLD) {
            p.cancelled = true;
            emit ProposalCancelled(proposalId);
            return;
        }
        require(msg.sender == p.proposer, "Not proposer");
        p.cancelled = true;
        emit ProposalCancelled(proposalId);
    }

    function getProposalState(uint256 proposalId) external view returns (ProposalState) {
        Proposal storage p = proposals[proposalId];
        if (p.cancelled) return ProposalState.Cancelled;
        if (p.executed) return ProposalState.Executed;
        if (block.timestamp <= p.endTime) return ProposalState.Active;
        if (p.votesFor >= QUORUM && p.votesFor > p.votesAgainst) return ProposalState.Succeeded;
        return ProposalState.Defeated;
    }
}
`;

const CLASSIC_CODE = `
const express = require('express');
const mysql = require('mysql');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const app = express();

const db = mysql.createConnection({ host: 'localhost', user: 'root', password: 'admin123' });
const JWT_SECRET = "supersecret123";
const AWS_KEY = "AKIAIOSFODNN7EXAMPLE";

// SQL Injection: user input concatenated directly
app.get('/user', (req, res) => {
  const id = req.query.id;
  db.query("SELECT * FROM users WHERE id = " + id, (err, result) => {
    res.json(result);
  });
});

// Weak JWT + password logged in plaintext
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  const token = jwt.sign({ user: username }, JWT_SECRET, { algorithm: 'none' });
  console.log('User logged in:', username, password);
  res.json({ token });
});

// IDOR: no ownership check
app.get('/document/:id', (req, res) => {
  db.query("SELECT * FROM documents WHERE id = " + req.params.id, (err, doc) => {
    res.json(doc);
  });
});

// Weak crypto: MD5 for passwords, Math.random for tokens
app.post('/register', (req, res) => {
  const hash = crypto.createHash('md5').update(req.body.password).digest('hex');
  const resetToken = Math.random().toString(36);
  res.json({ hash, resetToken });
});

// XSS: unescaped user input rendered as HTML
app.get('/greet', (req, res) => {
  res.send('<h1>Hello ' + req.query.name + '</h1>');
});

// CORS too permissive on authenticated endpoint
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  next();
});
`;

async function runTest(label: string, code: string) {
  console.log("\n" + "=".repeat(60));
  console.log(`TEST: ${label}`);
  console.log("=".repeat(60));

  const rawFindings: string[] = [];

  try {
    for await (const event of runAudit(code, ["static", "semantic", "injection", "auth", "crypto", "data-leak"])) {
      if (event.type === "agent_start") {
        process.stdout.write(`\n  [${event.agent}] scanning...`);
      } else if (event.type === "agent_complete") {
        process.stdout.write(` ${event.count} finding(s)`);
      } else if (event.type === "finding") {
        const sev = event.finding.severity.toUpperCase().padEnd(8);
        console.log(`\n    → [${sev}] ${event.finding.title} (line ${event.finding.location.line})`);
        rawFindings.push(event.finding.title);
      } else if (event.type === "validated") {
        const f = event.finding;
        if (f.confirmed) {
          console.log(`\n  ✓ [${f.severity.toUpperCase().padEnd(8)}] ${f.title}`);
          if (f.validatorNote) console.log(`     PoC: ${f.validatorNote}`);
        } else {
          console.log(`\n  ✗ [FALSE POSITIVE] ${f.title} — ${f.validatorNote}`);
        }
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("429")) {
      console.log(`\n  ⚠ Gemini quota exceeded (free tier limit reached) — skipping Gemini agent`);
    } else {
      console.log(`\n  ✗ Error: ${message.slice(0, 300)}`);
    }
  }

  console.log(`\n\n  Total raw findings: ${rawFindings.length}`);
}

(async () => {
  await runTest("SMART CONTRACT — ThorFi Protocol", SOLIDITY_CODE);
  console.log("\n" + "=".repeat(60));
  console.log("Done.");
})();
