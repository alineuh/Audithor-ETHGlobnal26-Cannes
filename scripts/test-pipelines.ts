import { config } from "dotenv";
config({ path: ".env.local" });

import { runAudit } from "../src/agents/router";

const SOLIDITY_CODE = `
pragma solidity ^0.7.0;

contract VulnerableBank {
  mapping(address => uint) public balances;
  address public owner;

  constructor() { owner = msg.sender; }

  function deposit() public payable {
    balances[msg.sender] += msg.value;
  }

  // Reentrancy: state updated AFTER external call
  function withdraw(uint amount) public {
    require(balances[msg.sender] >= amount);
    (bool success,) = msg.sender.call{value: amount}("");
    require(success);
    balances[msg.sender] -= amount;
  }

  // Missing access control: anyone can drain
  function emergencyWithdraw() public {
    payable(msg.sender).transfer(address(this).balance);
  }

  // Timestamp dependence for randomness
  function random() public view returns (uint) {
    return uint(keccak256(abi.encodePacked(block.timestamp)));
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
  await runTest("SMART CONTRACT (Solidity)", SOLIDITY_CODE);
  await runTest("CLASSIC CODE (Node.js/Express)", CLASSIC_CODE);
  console.log("\n" + "=".repeat(60));
  console.log("Done.");
})();
