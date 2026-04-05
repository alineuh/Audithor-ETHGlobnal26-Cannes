"use client";

import { useState, useRef, useEffect } from 'react'
import { useCoordinator } from '@/hooks/useAuditSSE'
import type { AuditFinding, ContractInput } from '@/types/audit'
import { AGENT_REGISTRY } from '@/agents/agent-registry'
import type { AgentName, PipelineType } from '@/agents/types'

// Inline pipeline detection to avoid importing orchestrator (needs API keys at module load)
const SOLIDITY_PATTERNS = [/pragma\s+solidity/i, /\bcontract\s+\w+/i, /\bmapping\s*\(/i, /\baddress\s+public\b/i]
function detectPipeline(code: string): PipelineType {
  return SOLIDITY_PATTERNS.some(p => p.test(code)) ? 'smart-contract' : 'classic'
}
import ClickSpark from '@/components/external/ClickSpark'
import AudithorLogo from '@/components/external/AudithorLogo'
import NanoCounter from '@/components/external/NanoCounter'
import { BentoCard } from '@/components/external/MagicBento'
import { useRouter } from 'next/navigation'

// --- DEMO DATA ---
const DEMO_FINDINGS: AuditFinding[] = [
  { severity: 'CRITICAL', title: 'Reentrancy in withdraw()', line: 14, description: 'State variable updated after external call. Attacker can recursively drain all funds before balance updates.' },
  { severity: 'HIGH', title: 'Missing access control', line: 8, description: 'No owner or role-based restriction on deposit(). Any address can interact without authorization.' },
  { severity: 'MEDIUM', title: 'Unchecked return value', line: 13, description: 'Low-level call() return not fully validated. Silent failures can leave contract state inconsistent.' },
  { severity: 'HIGH', title: 'Unprotected selfdestruct path', line: 11, description: 'Contract balance can be forcibly manipulated. No circuit breaker or pause mechanism present.' },
  { severity: 'MEDIUM', title: 'Integer overflow risk', line: 9, description: 'Pre-0.8 arithmetic patterns detected. Explicit SafeMath usage recommended for clarity.' },
  { severity: 'LOW', title: 'No event emissions', line: 6, description: 'Deposit and withdraw operations emit no events, making off-chain tracking and auditing difficult.' },
]

const SAMPLE_CONTRACT = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract VulnerableVault {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw(uint256 amount) external {
        require(balances[msg.sender] >= amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok);
        // ⚠ State update AFTER external call — reentrancy!
        balances[msg.sender] -= amount;
    }
}`

// --- SEVERITY CONFIG ---
const SEV: Record<string, { border: string; badge: string; text: string }> = {
  CRITICAL: { border: '#ef4444', badge: 'rgba(239,68,68,0.1)',  text: '#ef4444' },
  HIGH:     { border: '#f97316', badge: 'rgba(249,115,22,0.1)', text: '#f97316' },
  MEDIUM:   { border: '#f59e0b', badge: 'rgba(245,158,11,0.1)', text: '#f59e0b' },
  LOW:      { border: '#3b82f6', badge: 'rgba(59,130,246,0.1)', text: '#3b82f6' },
  INFO:     { border: '#475569', badge: 'rgba(71,85,105,0.1)',  text: '#475569' },
}

const DEFAULT_SEV = { border: '#475569', badge: 'rgba(71,85,105,0.1)', text: '#475569' }


// --- FINDING CARD ---
function FindingCard({ finding }: { finding: AuditFinding }) {
  const s = SEV[finding.severity] ?? DEFAULT_SEV
  return (
    <div className="finding-card" style={{
      borderRadius: 6,
      background: 'rgba(6,11,24,0.75)',
      border: '1px solid rgba(37,99,235,0.1)',
      borderLeft: `3px solid ${s.border}`,
      padding: '10px 13px',
      display: 'flex', flexDirection: 'column', gap: 5,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={{
          fontSize: 9, fontWeight: 700, padding: '2px 6px',
          borderRadius: 3, letterSpacing: '0.06em',
          fontFamily: 'JetBrains Mono, monospace',
          background: s.badge, color: s.text, flexShrink: 0,
        }}>{finding.severity}</span>
        {finding.agent && (
          <span style={{
            fontSize: 8, fontWeight: 600, padding: '2px 6px',
            borderRadius: 3, letterSpacing: '0.04em',
            fontFamily: 'JetBrains Mono, monospace',
            background: 'rgba(37,99,235,0.1)', color: '#60a5fa',
            border: '1px solid rgba(37,99,235,0.2)', flexShrink: 0,
          }}>{finding.agent}</span>
        )}
        <span style={{ fontSize: 12.5, fontWeight: 600, color: '#e2f0f7', letterSpacing: '-0.01em' }}>
          {finding.title}
        </span>
      </div>
      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#334155' }}>
        line {finding.line}
      </div>
      <div style={{ fontSize: 11.5, color: '#475569', lineHeight: 1.5 }}>
        {finding.description}
      </div>
    </div>
  )
}

// --- EMPTY STATE ---
function EmptyState({ scanning }: { scanning: boolean }) {
  if (scanning) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }}>
        <div style={{ width: '50%', height: 1, background: 'linear-gradient(90deg, transparent, #2563eb, transparent)', opacity: 0.4 }}/>
        <span style={{ color: '#475569', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}>scanning for vulnerabilities...</span>
      </div>
    )
  }
  return null
}

// --- MAIN APP ---
declare global {
  interface Window {
    ethereum?: { request: (args: { method: string }) => Promise<string[]> }
  }
}

export default function AuditDashboard() {
  const coordinator = useCoordinator()
  const router = useRouter()
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [source, setSource] = useState(SAMPLE_CONTRACT)
  const [activeTab, setActiveTab] = useState(0)
  const [contractAddress, setContractAddress] = useState('')

  // Agent selection
  const [selectedAgents, setSelectedAgents] = useState<AgentName[]>([])
  const [detectedPipeline, setDetectedPipeline] = useState<PipelineType>('classic')
  // Change 5: findings filter
  const [activeFilter, setActiveFilter] = useState<string | null>(null)

  // Auto-detect pipeline from code and pre-select relevant agents
  const updatePipeline = (code: string) => {
    const pipeline = detectPipeline(code)
    setDetectedPipeline(pipeline)
    const relevant = AGENT_REGISTRY.filter(a => a.pipeline === pipeline).map(a => a.id)
    setSelectedAgents(relevant)
  }

  const toggleAgent = (id: AgentName) => {
    setSelectedAgents(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    )
  }

  const totalRate = selectedAgents.reduce((sum, id) => {
    const agent = AGENT_REGISTRY.find(a => a.id === id)
    return sum + (agent?.ratePerSecond ?? 0)
  }, 0)

  // Auto-detect pipeline on mount with sample contract
  useEffect(() => { updatePipeline(source) }, [])

  const [scanning, setScanning] = useState(false)

  const [nanoTxs, setNanoTxs] = useState<{ id: number; amount: string; time: string; from: string }[]>([])
  const txCounter = useRef(0)

  const isLive = true
  const status = coordinator.status
  const findings = coordinator.findings
  const totalConsumed = coordinator.totalConsumed
  const authCount = coordinator.authCount
  const timeRemaining = coordinator.timeRemaining
  const deposit = coordinator.deposit

  const consumedRatio = deposit > 0n ? Number((totalConsumed * 10000n) / deposit) / 10000 : 0

  // Change 5: filtered findings
  const displayedFindings = activeFilter
    ? findings.filter(f => f.severity === activeFilter)
    : findings

  function formatUSDC(amount: bigint): string {
    const n = Number(amount) / 1e6
    return '$' + n.toFixed(6)
  }

  async function connectWallet() {
    if (!window.ethereum) { alert('Please install MetaMask'); return }
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' })
      setWalletAddress(accounts[0])
    } catch (e) { console.error(e) }
  }

  const sevCounts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
  findings.forEach(f => { sevCounts[f.severity]++ })

  const timeColor = timeRemaining < 10 ? '#ef4444' : timeRemaining < 20 ? '#f59e0b' : '#2563eb'

  void scanning
  void setScanning
  void DEMO_FINDINGS
  void nanoTxs
  void setNanoTxs
  void txCounter

  return (
    <ClickSpark sparkColor="#2563eb" sparkCount={6} sparkRadius={20} sparkSize={8}>
      <div style={{ minHeight: '100vh', background: '#060b18', display: 'flex', flexDirection: 'column' }}>

        {/* TOP NAVBAR */}
        <nav style={{
          height: 60,
          background: 'rgba(6,11,24,0.95)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(37,99,235,0.12)',
          display: 'flex', alignItems: 'center',
          padding: '0 24px', gap: 16, flexShrink: 0, zIndex: 10,
          position: 'sticky', top: 0,
        }}>
          <button onClick={() => router.push('/')} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 10, padding: 0,
          }}>
            <AudithorLogo size={32}/>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.03em', fontFamily: 'Inter, sans-serif' }}>
                <span style={{ color: '#2563eb' }}>Audit</span>
                <span style={{ color: '#e2f0f7' }}>hor</span>
              </div>
              <div style={{ fontSize: 8, letterSpacing: '0.18em', color: '#475569', fontWeight: 600, fontFamily: 'JetBrains Mono, monospace' }}>
                SECURITY · STREAM
              </div>
            </div>
          </button>

          {/* Change 1: borderRadius 20→6 */}
          <div style={{
            background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.25)',
            color: '#3b82f6', borderRadius: 6, padding: '3px 10px',
            fontSize: 10, fontWeight: 600, letterSpacing: '0.08em',
            fontFamily: 'JetBrains Mono, monospace',
          }}>HEDERA TESTNET</div>

          <div style={{ flex: 1 }}/>

          <div style={{ display: 'flex', gap: 4 }}>
            {(['Dashboard', 'History', 'Certifications'] as const).map((item, i) => (
              <button key={item} style={{
                background: i === 0 ? 'rgba(37,99,235,0.12)' : 'transparent',
                border: i === 0 ? '1px solid rgba(37,99,235,0.25)' : '1px solid transparent',
                color: i === 0 ? '#3b82f6' : '#475569',
                borderRadius: 6, padding: '6px 14px',
                fontSize: 12, fontWeight: 600, cursor: 'pointer',
                fontFamily: 'Inter, sans-serif', transition: 'all 0.2s',
              }}>{item}</button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
              color: '#10b981', borderRadius: 6, padding: '5px 12px',
              fontSize: 11, fontWeight: 600,
            }}>World ID ✓</div>

            {walletAddress ? (
              <div style={{
                fontFamily: 'JetBrains Mono, monospace', fontSize: 11,
                color: '#3b82f6', background: 'rgba(37,99,235,0.08)',
                border: '1px solid rgba(37,99,235,0.2)',
                borderRadius: 6, padding: '5px 12px',
              }}>
                {walletAddress.slice(0,6)}...{walletAddress.slice(-4)}
              </div>
            ) : (
              <button onClick={connectWallet} style={{
                background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                color: 'white', border: 'none', borderRadius: 6,
                padding: '7px 16px', fontSize: 12, fontWeight: 700,
                cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                boxShadow: '0 0 16px rgba(37,99,235,0.25)',
              }}>Connect Wallet</button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: isLive ? '#10b981' : '#2563eb' }}/>
              <span style={{ fontSize: 11, color: isLive ? '#10b981' : '#475569', fontFamily: 'JetBrains Mono, monospace' }}>
                {isLive ? 'Live' : 'Demo'}
              </span>
            </div>
          </div>
        </nav>

        {/* MAIN CONTENT */}
        <main style={{
          flex: 1, display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 20, padding: '20px 24px 96px',
          minHeight: 0,
        }}>

          {/* LEFT COLUMN */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: 'calc(100vh - 160px)', minHeight: 0 }}>

            {/* Hero banner — compact */}
            <div style={{
              background: 'rgba(37,99,235,0.06)',
              border: '1px solid rgba(37,99,235,0.15)',
              borderRadius: 8, padding: '10px 14px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexShrink: 0,
            }}>
              <div>
                <div style={{ fontSize: 9, color: '#475569', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.1em', fontWeight: 600, marginBottom: 3 }}>
                  SMART CONTRACT AUDIT
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#e2f0f7', letterSpacing: '-0.01em' }}>
                  AI-Powered Security Scanner
                </div>
                <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>
                  Pay per second · Verified by World ID
                </div>
              </div>
              <div style={{
                width: 32, height: 32, borderRadius: 6,
                background: 'rgba(37,99,235,0.12)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 14, flexShrink: 0,
              }}>🔍</div>
            </div>

            {/* Agent selector — toggleable cards */}
            <div style={{ flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <div style={{
                  fontSize: 9, fontWeight: 700, color: '#475569',
                  letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace',
                }}>SELECT AGENTS</div>
                <div style={{
                  fontSize: 9, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700,
                }}>
                  {selectedAgents.length} selected · {totalRate.toFixed(2)} HBAR/s
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {AGENT_REGISTRY.map(agent => {
                  const selected = selectedAgents.includes(agent.id)
                  const relevant = agent.pipeline === detectedPipeline
                  const isActive = coordinator.activeAgent === agent.id
                  return (
                    <div
                      key={agent.id}
                      onClick={() => toggleAgent(agent.id)}
                      style={{
                        background: isActive ? 'rgba(16,185,129,0.12)' : selected ? 'rgba(37,99,235,0.12)' : '#0a0f1e',
                        border: isActive ? '1px solid rgba(16,185,129,0.5)' : selected ? '1px solid rgba(37,99,235,0.5)' : '1px solid rgba(37,99,235,0.12)',
                        borderRadius: 6, padding: '8px 10px',
                        cursor: 'pointer',
                        opacity: relevant ? 1 : 0.5,
                        transition: 'all 0.15s',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: isActive ? '#10b981' : selected ? '#e2f0f7' : '#64748b' }}>
                          {isActive && <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite', marginRight: 4 }}>◌</span>}
                          {agent.label}
                        </span>
                        <div style={{
                          width: 14, height: 14, borderRadius: 3,
                          background: selected ? '#2563eb' : 'rgba(37,99,235,0.1)',
                          border: selected ? 'none' : '1px solid rgba(37,99,235,0.3)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 9, color: 'white', fontWeight: 700,
                        }}>
                          {selected && '✓'}
                        </div>
                      </div>
                      <div style={{
                        fontSize: 9, color: '#334155', marginTop: 3,
                        fontFamily: 'JetBrains Mono, monospace',
                      }}>
                        {agent.ratePerSecond} HBAR/s · {agent.pipeline === 'smart-contract' ? 'Solidity' : 'Classic'}
                      </div>
                      <div style={{ fontSize: 9, color: '#475569', marginTop: 2, lineHeight: 1.4 }}>
                        {agent.description.slice(0, 60)}{agent.description.length > 60 ? '…' : ''}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div style={{
                marginTop: 6, fontSize: 9, color: '#334155',
                fontFamily: 'JetBrains Mono, monospace', textAlign: 'center',
              }}>
                + ValidatorAgent (Llama 3.3 70B) always runs · free
              </div>
            </div>

            {/* Code card */}
            <div style={{
              flex: 1, minHeight: 0,
              background: '#0a0f1e',
              border: '1px solid rgba(37,99,235,0.15)',
              borderRadius: 8, overflow: 'hidden',
              display: 'flex', flexDirection: 'column',
            }}>
              <div style={{
                display: 'flex',
                borderBottom: '1px solid rgba(37,99,235,0.1)',
                flexShrink: 0, padding: '0 4px',
              }}>
                {['Paste Source', 'On-Chain Address'].map((tab, i) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(i)}
                    style={{
                      padding: '10px 14px', fontSize: 12, fontWeight: 500,
                      cursor: 'pointer', border: 'none', outline: 'none',
                      color: activeTab === i ? '#3b82f6' : '#334155',
                      borderBottom: activeTab === i ? '2px solid #2563eb' : '2px solid transparent',
                      background: 'transparent',
                      transition: 'all 0.15s', fontFamily: 'Inter, sans-serif',
                    }}
                  >{tab}</button>
                ))}
              </div>

              <div style={{ flex: 1, position: 'relative', minHeight: 0, overflow: 'hidden' }}>
                {activeTab === 0 ? (
                  <>
                    <textarea
                      value={source}
                      onChange={e => { setSource(e.target.value); updatePipeline(e.target.value); }}
                      style={{
                        flex: 1, width: '100%',
                        background: '#060b18', color: '#8ab4c8',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontSize: 12.5, lineHeight: 1.7,
                        padding: '16px 16px 16px 14px',
                        borderLeft: '3px solid #2563eb',
                        border: 'none', outline: 'none',
                        resize: 'none', display: 'block',
                        minHeight: 280,
                      }}
                      className="code-content"
                      spellCheck={false}
                    />
                    <div className={`scan-line ${status === 'ACTIVE' ? 'active' : ''}`}/>
                  </>
                ) : (
                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', height: '100%' }}>
                    <div>
                      <label style={{ fontSize: 10, fontWeight: 600, color: '#334155', letterSpacing: '0.08em', display: 'block', marginBottom: 7, fontFamily: 'JetBrains Mono, monospace' }}>
                        CONTRACT ADDRESS
                      </label>
                      <div style={{ position: 'relative' }}>
                        <span style={{
                          position: 'absolute', left: 11, top: '50%',
                          transform: 'translateY(-50%)',
                          fontFamily: 'JetBrains Mono, monospace',
                          fontSize: 13, color: '#334155', pointerEvents: 'none',
                        }}>0x</span>
                        <input
                          value={contractAddress}
                          onChange={e => setContractAddress(e.target.value)}
                          placeholder="7f3a4b8c9d2e1f0a..."
                          style={{
                            width: '100%', background: 'rgba(37,99,235,0.05)',
                            border: '1px solid rgba(37,99,235,0.15)', borderRadius: 4,
                            padding: '10px 12px 10px 34px',
                            fontFamily: 'JetBrains Mono, monospace',
                            fontSize: 12, color: '#e2f0f7', outline: 'none',
                          }}
                        />
                      </div>
                      {contractAddress.length > 0 && (
                        <div style={{ marginTop: 5, fontSize: 11, color: contractAddress.length === 40 ? '#10b981' : '#475569', fontFamily: 'JetBrains Mono, monospace' }}>
                          {contractAddress.length === 40 ? '✓ valid address' : `${40 - contractAddress.length} more chars`}
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={{ fontSize: 10, fontWeight: 600, color: '#334155', letterSpacing: '0.08em', display: 'block', marginBottom: 7, fontFamily: 'JetBrains Mono, monospace' }}>
                        NETWORK
                      </label>
                      <select style={{
                        width: '100%', background: 'rgba(37,99,235,0.05)',
                        border: '1px solid rgba(37,99,235,0.15)', borderRadius: 4,
                        padding: '10px 12px', fontSize: 12,
                        color: '#e2f0f7', outline: 'none',
                      }}>
                        <option style={{ background: '#060b18' }}>Hedera Testnet</option>
                        <option style={{ background: '#060b18' }}>Ethereum Mainnet</option>
                        <option style={{ background: '#060b18' }}>Base</option>
                      </select>
                    </div>

                    <div style={{
                      background: 'rgba(37,99,235,0.05)', border: '1px solid rgba(37,99,235,0.12)',
                      borderRadius: 4, padding: '10px 12px',
                      fontSize: 11.5, color: '#475569', lineHeight: 1.6,
                    }}>
                      The scanner will fetch the verified Solidity source from the block explorer and analyze it in real time.
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Status pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                borderRadius: 4, padding: '4px 10px', fontSize: 10,
                fontWeight: 600, fontFamily: 'JetBrains Mono, monospace',
                background: 'rgba(6,11,24,0.85)', border: '1px solid rgba(37,99,235,0.12)',
                color: status === 'ACTIVE' ? '#10b981' : status === 'CLOSED' ? '#3b82f6' : '#334155',
              }}>
                {status === 'ACTIVE' && <div className="pulse-dot" style={{ width: 5, height: 5, borderRadius: '50%', background: '#10b981' }}/>}
                {status}
              </div>
              <span style={{ fontSize: 11, color: '#1e293b', fontFamily: 'JetBrains Mono, monospace' }}>
                audit.audithor.eth
              </span>
            </div>

            {/* Single launch button */}
            <button
              onClick={() => {
                if (status === 'IDLE') {
                  coordinator.runAudit({ mode: 'source', source, address: contractAddress, chain: 'Hedera Testnet' } as ContractInput, true, selectedAgents)
                } else if (status === 'CLOSED') {
                  coordinator.runAudit({ mode: 'source', source, address: contractAddress, chain: 'Hedera Testnet' } as ContractInput, true, selectedAgents)
                }
              }}
              style={{
                background: status === 'ACTIVE'
                  ? 'rgba(37,99,235,0.1)'
                  : status === 'CLOSED'
                  ? 'rgba(16,185,129,0.1)'
                  : 'linear-gradient(135deg, #1d4ed8, #2563eb)',
                color: status === 'ACTIVE' ? '#3b82f6' : status === 'CLOSED' ? '#10b981' : 'white',
                border: status === 'ACTIVE' ? '1px solid rgba(37,99,235,0.3)' : 'none',
                borderRadius: 6, padding: '14px 24px',
                fontSize: 14, fontWeight: 700,
                cursor: status === 'ACTIVE' ? 'not-allowed' : 'pointer',
                width: '100%', fontFamily: 'Inter, sans-serif',
                boxShadow: status === 'IDLE' ? '0 4px 20px rgba(37,99,235,0.3)' : 'none',
                transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                flexShrink: 0,
              }}
            >
              {status === 'IDLE' && <><span>⚡</span> Launch Analysis</>}
              {status === 'ACTIVE' && <><span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>◌</span> Scanning...</>}
              {status === 'CLOSED' && <><span>↩</span> New Scan</>}
              {(status === 'OPENING' || status === 'CLOSING') && 'Processing...'}
              {status === 'TERMINATED' && 'Terminated'}
            </button>

            {/* View Encrypted Results button */}
            {status === 'CLOSED' && coordinator.streamId && (
              <button
                onClick={() => router.push(`/results/${coordinator.streamId}`)}
                style={{
                  background: 'rgba(37,99,235,0.1)',
                  color: '#3b82f6',
                  border: '1px solid rgba(37,99,235,0.3)',
                  borderRadius: 6, padding: '12px 24px',
                  fontSize: 13, fontWeight: 700,
                  cursor: 'pointer',
                  width: '100%', fontFamily: 'Inter, sans-serif',
                  transition: 'all 0.2s',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                  flexShrink: 0,
                }}
              >
                <span>🔐</span> View Encrypted Results
              </button>
            )}
          </div>

          {/* RIGHT: Findings panel */}
          <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>

            {status === 'IDLE' ? (
              /* Idle placeholder — Change 1: borderRadius 12→6 */
              <div style={{
                flex: 1, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                background: 'rgba(37,99,235,0.03)',
                border: '1px dashed rgba(37,99,235,0.12)',
                borderRadius: 6, gap: 16,
              }}>
                <div style={{ width: 56, height: 56, position: 'relative', opacity: 0.25 }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, width: 16, height: 16, borderTop: '2px solid #2563eb', borderLeft: '2px solid #2563eb' }}/>
                  <div style={{ position: 'absolute', top: 0, right: 0, width: 16, height: 16, borderTop: '2px solid #2563eb', borderRight: '2px solid #2563eb' }}/>
                  <div style={{ position: 'absolute', bottom: 0, left: 0, width: 16, height: 16, borderBottom: '2px solid #2563eb', borderLeft: '2px solid #2563eb' }}/>
                  <div style={{ position: 'absolute', bottom: 0, right: 0, width: 16, height: 16, borderBottom: '2px solid #2563eb', borderRight: '2px solid #2563eb' }}/>
                  <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 8, height: 8, borderRadius: '50%', background: '#3b82f6' }}/>
                </div>
                <div style={{ textAlign: 'center', fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
                  Launch an audit to see<br/>vulnerability findings
                </div>
                <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#1e293b' }}>
                  audit.audithor.eth
                </div>
              </div>
            ) : (
              /* Findings panel */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, height: '100%' }}>

                {/* Change 5: MagicBento clickable filter cards */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8, flexShrink: 0 }}>
                  {([
                    { key: 'CRITICAL', label: 'Critical', color: '#ef4444', glow: '239,68,68' },
                    { key: 'HIGH',     label: 'High',     color: '#f97316', glow: '249,115,22' },
                    { key: 'MEDIUM',   label: 'Medium',   color: '#f59e0b', glow: '245,158,11' },
                    { key: 'LOW',      label: 'Low',      color: '#3b82f6', glow: '59,130,246' },
                  ] as const).map(s => (
                    <BentoCard
                      key={s.key}
                      glowColor={s.glow}
                      onClick={() => setActiveFilter(activeFilter === s.key ? null : s.key)}
                      style={{
                        borderTop: `2px solid ${s.color}`,
                        padding: '10px 12px',
                        cursor: 'pointer',
                        outline: activeFilter === s.key ? `2px solid ${s.color}` : '2px solid transparent',
                        outlineOffset: '-2px',
                        opacity: activeFilter && activeFilter !== s.key ? 0.45 : 1,
                        transition: 'outline 0.15s, opacity 0.15s, transform 0.2s',
                      }}
                    >
                      <div style={{ fontSize: 22, fontWeight: 900, color: s.color, fontFamily: 'JetBrains Mono, monospace', lineHeight: 1 }}>
                        {sevCounts[s.key]}
                      </div>
                      <div style={{ fontSize: 10, color: '#475569', fontWeight: 600, marginTop: 5, letterSpacing: '0.05em' }}>
                        {s.label}
                        {activeFilter === s.key && <span style={{ marginLeft: 5, color: s.color }}>▼</span>}
                      </div>
                    </BentoCard>
                  ))}
                </div>

                {/* Findings list — Change 1: borderRadius 12→6 */}
                <div style={{
                  flex: 1, background: 'rgba(6,11,24,0.85)',
                  border: '1px solid rgba(37,99,235,0.12)',
                  borderRadius: 6, overflow: 'hidden',
                  display: 'flex', flexDirection: 'column', minHeight: 0,
                }}>
                  <div style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid rgba(37,99,235,0.1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    flexShrink: 0,
                  }}>
                    {/* Change 5: filtered header */}
                    {activeFilter ? (
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>
                        Showing: <span style={{ color: SEV[activeFilter]?.text }}>{activeFilter}</span>
                        <span style={{ color: '#475569', fontWeight: 400 }}> ({displayedFindings.length})</span>
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#e2f0f7' }}>
                        Security Findings
                        {findings.length > 0 && (
                          <span style={{
                            marginLeft: 8, background: '#2563eb', color: 'white',
                            borderRadius: 4, padding: '1px 7px', fontSize: 10, fontWeight: 700,
                          }}>{findings.length}</span>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {/* Change 5: clear filter button */}
                      {activeFilter && (
                        <button
                          onClick={() => setActiveFilter(null)}
                          style={{
                            background: 'none', border: '1px solid rgba(37,99,235,0.3)',
                            color: '#3b82f6', borderRadius: 4,
                            padding: '2px 8px', fontSize: 10,
                            cursor: 'pointer', fontFamily: 'JetBrains Mono, monospace', fontWeight: 600,
                          }}
                        >✕ clear</button>
                      )}
                      {status === 'ACTIVE' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#10b981', fontFamily: 'JetBrains Mono, monospace' }}>
                          <div className="pulse-dot" style={{ width: 5, height: 5, borderRadius: '50%', background: '#10b981' }}/>
                          scanning
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="findings-list" style={{
                    flex: 1, overflowY: 'auto',
                    padding: 10, display: 'flex',
                    flexDirection: 'column', gap: 7,
                  }}>
                    {displayedFindings.length === 0
                      ? <EmptyState scanning={status === 'ACTIVE'}/>
                      : displayedFindings.map((f, i) => <FindingCard key={`${f.title}-${i}`} finding={f}/>)
                    }
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* BOTTOM COST BAR */}
        <div style={{
          position: 'fixed', bottom: 0, left: 0, right: 0,
          height: 80,
          background: 'rgba(6,11,24,0.95)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderTop: '1px solid rgba(37,99,235,0.1)',
          zIndex: 100, padding: '10px 24px',
          display: 'flex', flexDirection: 'column', gap: 7,
        }}>

          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div style={{ flexShrink: 0, minWidth: 120 }}>
              <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1, color: '#2563eb' }}>
                <NanoCounter value={totalConsumed} />
              </div>
              <div style={{ fontSize: 10, color: '#334155', marginTop: 2, fontFamily: 'JetBrains Mono, monospace' }}>
                {status === 'ACTIVE'
                  ? `$0.000080/s · World ID -20%`
                  : status === 'CLOSED'
                  ? `${findings.length} findings · complete`
                  : 'ready to scan'
                }
              </div>
            </div>

            <div style={{ flex: 1 }}>
              {status === 'IDLE' ? (
                <div style={{ height: 4, background: 'rgba(37,99,235,0.08)', borderRadius: 2, border: '1px dashed rgba(37,99,235,0.15)' }}/>
              ) : (
                <div style={{ height: 4, background: 'rgba(37,99,235,0.08)', borderRadius: 2, position: 'relative', overflow: 'visible' }}>
                  <div style={{
                    height: '100%', borderRadius: 2,
                    background: 'linear-gradient(90deg, #1d4ed8, #2563eb, #3b82f6)',
                    width: `${Math.min(consumedRatio * 100, 100)}%`,
                    transition: 'width 1s linear', position: 'relative',
                  }}>
                    {status === 'ACTIVE' && (
                      <div className="cost-dot" style={{
                        position: 'absolute', right: -5, top: '50%',
                        width: 9, height: 9, borderRadius: '50%', background: '#3b82f6',
                      }}/>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div style={{
              flexShrink: 0, display: 'flex', alignItems: 'center', gap: 14,
              opacity: status === 'IDLE' ? 0.25 : 1, transition: 'opacity 0.3s',
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 13, fontWeight: 700, color: '#2563eb' }}>{authCount}</div>
                <div style={{ fontSize: 9, color: '#334155', letterSpacing: '0.06em', textTransform: 'uppercase' as const }}>sigs</div>
              </div>
              <div style={{ width: 1, height: 20, background: 'rgba(37,99,235,0.15)' }}/>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 13, fontWeight: 700, color: timeColor }}>
                  {status === 'IDLE' ? '--' : `${timeRemaining}s`}
                </div>
                <div style={{ fontSize: 9, color: '#334155', letterSpacing: '0.06em', textTransform: 'uppercase' as const }}>left</div>
              </div>
              {status === 'CLOSED' && (
                <>
                  <div style={{ width: 1, height: 20, background: 'rgba(37,99,235,0.15)' }}/>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, fontWeight: 700, color: '#10b981' }}>
                      {formatUSDC(BigInt(1000000) - totalConsumed)}
                    </div>
                    <div style={{ fontSize: 9, color: '#334155', letterSpacing: '0.06em', textTransform: 'uppercase' as const }}>refund</div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Change 3: Fixed nano-tx feed */}
          <div style={{
            display: 'flex', gap: 6, alignItems: 'center',
            height: 24, overflow: 'hidden', position: 'relative', flex: 1,
          }}>
            {status === 'IDLE' ? (
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#334155' }}>
                — nanopayment stream will appear here
              </span>
            ) : nanoTxs.length === 0 ? (
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#334155' }}>
                Initializing stream...
              </span>
            ) : (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', animation: 'slideLeft 0.3s ease', width: '100%', overflow: 'hidden' }}>
                {nanoTxs.slice(0, 8).map((tx, i) => (
                  <div key={tx.id} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    background: i === 0 ? 'rgba(16,185,129,0.15)' : 'rgba(37,99,235,0.08)',
                    border: `1px solid ${i === 0 ? 'rgba(16,185,129,0.3)' : 'rgba(37,99,235,0.15)'}`,
                    borderRadius: 4, padding: '2px 8px', flexShrink: 0,
                    opacity: Math.max(0.25, 1 - i * 0.1),
                    animation: i === 0 ? 'txIn 0.3s ease forwards' : 'none',
                  }}>
                    <div style={{ width: 5, height: 5, borderRadius: '50%', background: i === 0 ? '#10b981' : '#2563eb', flexShrink: 0 }}/>
                    <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, fontWeight: 700, color: i === 0 ? '#10b981' : '#3b82f6', whiteSpace: 'nowrap' }}>
                      {tx.amount}
                    </span>
                    <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 9, color: '#64748b', whiteSpace: 'nowrap' }}>
                      {tx.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </ClickSpark>
  )
}
