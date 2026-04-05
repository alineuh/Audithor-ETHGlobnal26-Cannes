import { config } from "dotenv";
config({ path: ".env.local" });

import { runAudit } from "../src/agents/router";

const SOLIDITY_CODE = `
pragma solidity ^0.8.0;

interface IERC20 {
    function totalSupply() external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
    function allowance(address owner, address spender) external view returns (uint256);
}

interface IUniswapPair {
    function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast);
    function token0() external view returns (address);
    function token1() external view returns (address);
    function swap(uint amount0Out, uint amount1Out, address to, bytes calldata data) external;
    function balance() external view returns (uint256);
}

interface IFlashLoanReceiver {
    function executeOperation(address token, uint256 amount, uint256 fee, bytes calldata data) external returns (bool);
}

contract ThorFiLendingPool {

    address public owner;
    address public immutable thorToken;
    address public immutable uniswapPair;

    uint256 public constant COLLATERAL_RATIO = 150;
    uint256 public constant FLASH_LOAN_FEE = 3;
    uint256 public constant LIQUIDATION_BONUS = 10;
    uint256 public constant INTEREST_RATE = 5;

    uint256 public totalDeposits;
    uint256 public totalBorrowed;
    uint256 public lastAccrualBlock;
    uint256 public accumulatedFees;

    struct Position {
        uint256 collateral;
        uint256 debt;
        uint256 lastBlock;
    }

    mapping(address => uint256) public ethDeposits;
    mapping(address => Position) public positions;
    mapping(address => bool) public liquidators;
    mapping(address => bool) public flashLoanWhitelist;

    bool public paused;

    event Deposited(address indexed user, uint256 amount);
    event Borrowed(address indexed user, uint256 amount, uint256 collateral);
    event Repaid(address indexed user, uint256 amount);
    event Liquidated(address indexed user, address indexed liquidator, uint256 debtRepaid, uint256 collateralSeized);
    event FlashLoan(address indexed receiver, uint256 amount, uint256 fee);
    event OwnershipTransferred(address indexed oldOwner, address indexed newOwner);

    constructor(address _thorToken, address _uniswapPair) {
        owner = msg.sender;
        thorToken = _thorToken;
        uniswapPair = _uniswapPair;
        lastAccrualBlock = block.number;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "Protocol paused");
        _;
    }

    function depositCollateral() external payable whenNotPaused {
        require(msg.value > 0, "Zero deposit");
        ethDeposits[msg.sender] += msg.value;
        totalDeposits += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function borrow(uint256 thorAmount) external whenNotPaused {
        _accrueInterest();
        uint256 thorPrice = _getSpotPrice();
        uint256 collateralRequired = (thorAmount * thorPrice * COLLATERAL_RATIO) / (100 * 1e18);
        require(ethDeposits[msg.sender] >= collateralRequired, "Insufficient collateral");
        ethDeposits[msg.sender] -= collateralRequired;
        positions[msg.sender].collateral += collateralRequired;
        positions[msg.sender].debt += thorAmount;
        positions[msg.sender].lastBlock = block.number;
        totalBorrowed += thorAmount;
        require(IERC20(thorToken).transfer(msg.sender, thorAmount), "Transfer failed");
        emit Borrowed(msg.sender, thorAmount, collateralRequired);
    }

    function repay(uint256 thorAmount) external whenNotPaused {
        Position storage pos = positions[msg.sender];
        require(pos.debt >= thorAmount, "Overpayment");
        _accrueInterest();
        require(IERC20(thorToken).transferFrom(msg.sender, address(this), thorAmount), "Transfer failed");
        uint256 collateralToReturn = (pos.collateral * thorAmount) / pos.debt;
        (bool success, ) = msg.sender.call{value: collateralToReturn}("");
        require(success, "ETH transfer failed");
        pos.debt -= thorAmount;
        pos.collateral -= collateralToReturn;
        totalBorrowed -= thorAmount;
        emit Repaid(msg.sender, thorAmount);
    }

    function liquidate(address borrower) external whenNotPaused {
        require(liquidators[msg.sender] || true, "Not a liquidator");
        Position storage pos = positions[borrower];
        require(pos.debt > 0, "No debt");
        uint256 thorPrice = _getSpotPrice();
        uint256 debtValue = (pos.debt * thorPrice) / 1e18;
        uint256 collateralValue = pos.collateral;
        require(collateralValue * 100 < debtValue * 120, "Position healthy");
        uint256 bonus = (pos.collateral * LIQUIDATION_BONUS) / 100;
        uint256 seized = pos.collateral + bonus;
        require(IERC20(thorToken).transferFrom(msg.sender, address(this), pos.debt), "Repay failed");
        delete positions[borrower];
        totalBorrowed -= pos.debt;
        payable(msg.sender).transfer(seized);
        emit Liquidated(borrower, msg.sender, pos.debt, seized);
    }

    function flashLoan(address receiver, uint256 amount, bytes calldata data) external whenNotPaused {
        require(flashLoanWhitelist[receiver], "Not whitelisted");
        require(amount <= address(this).balance, "Insufficient liquidity");
        uint256 fee = (amount * FLASH_LOAN_FEE) / 1000;
        uint256 balanceBefore = address(this).balance;
        (bool sent,) = receiver.call{value: amount}("");
        require(sent, "Loan transfer failed");
        require(IFlashLoanReceiver(receiver).executeOperation(address(0), amount, fee, data), "Callback failed");
        require(address(this).balance >= balanceBefore + fee, "Flash loan not repaid");
        accumulatedFees += fee;
        emit FlashLoan(receiver, amount, fee);
    }

    function updateFlashLoanWhitelist(address account, bool status) external {
        flashLoanWhitelist[account] = status;
    }

    function _accrueInterest() internal {
        uint256 blocksDelta = block.number - lastAccrualBlock;
        if (blocksDelta == 0 || totalBorrowed == 0) return;
        uint256 interest = (totalBorrowed * INTEREST_RATE * blocksDelta) / (100 * 2_000_000);
        accumulatedFees += interest;
        totalBorrowed += interest;
        lastAccrualBlock = block.number;
    }

    function _getSpotPrice() internal view returns (uint256) {
        (uint112 reserve0, uint112 reserve1,) = IUniswapPair(uniswapPair).getReserves();
        address token0 = IUniswapPair(uniswapPair).token0();
        if (token0 == thorToken) {
            return (uint256(reserve1) * 1e18) / uint256(reserve0);
        } else {
            return (uint256(reserve0) * 1e18) / uint256(reserve1);
        }
    }

    function transferOwnership(address newOwner) external onlyOwner {
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function setPaused(bool _paused) external onlyOwner { paused = _paused; }
    function withdrawFees() external onlyOwner {
        uint256 fees = accumulatedFees;
        accumulatedFees = 0;
        payable(owner).transfer(fees);
    }

    receive() external payable {}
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
