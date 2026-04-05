"use client";

import { useState, useCallback, useRef, useEffect } from 'react'
import type { AuditFinding, StreamStatus, ContractInput } from '@/types/audit'

interface ClosedData {
  consumed: bigint
  refunded: bigint
  txHash: string
}

interface AuditSSEState {
  status: StreamStatus
  streamId: string | null
  totalConsumed: bigint
  effectiveRate: bigint
  baseRate: bigint
  deposit: bigint
  timeRemaining: number
  authCount: number
  verified: boolean
  findings: AuditFinding[]
  closedData: ClosedData | null
  connected: boolean
  activeAgent: string | null
  topicId: string | null
}

interface AuditSSEHook extends AuditSSEState {
  runAudit: (input: ContractInput, verified: boolean, selectedAgents?: string[]) => void
}

const DEMO_FINDINGS: AuditFinding[] = [
  { severity: 'CRITICAL', title: 'Reentrancy Vulnerability Detected', line: 15, description: 'External call before state update' },
  { severity: 'HIGH', title: 'Integer Overflow/Underflow Risk', line: 8, description: 'Unchecked arithmetic block detected' },
  { severity: 'MEDIUM', title: 'Missing Access Control', line: 3, description: 'Public functions lack access control' },
  { severity: 'LOW', title: 'Gas Optimization Opportunity', line: 1, description: 'Storage layout could be optimized' },
]

export function useCoordinator(): AuditSSEHook {
  const [state, setState] = useState<AuditSSEState>({
    status: 'IDLE',
    streamId: null,
    totalConsumed: 0n,
    effectiveRate: 0n,
    baseRate: 0n,
    deposit: 0n,
    timeRemaining: 0,
    authCount: 0,
    verified: false,
    findings: [],
    closedData: null,
    connected: true,
    activeAgent: null,
    topicId: null,
  })

  const eventSourceRef = useRef<EventSource | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const mountedRef = useRef(true)
  const auditIdRef = useRef<string | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (eventSourceRef.current) eventSourceRef.current.close()
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    let remaining = 90
    let auth = 0
    timerRef.current = setInterval(() => {
      if (!mountedRef.current) return
      remaining = Math.max(0, remaining - 1)
      auth += 1
      setState(prev => ({
        ...prev,
        timeRemaining: remaining,
        authCount: auth,
      }))
    }, 1000)
  }, [])

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const runAudit = useCallback((input: ContractInput, verified: boolean, selectedAgents?: string[]) => {
    // Close any existing connection
    if (eventSourceRef.current) eventSourceRef.current.close()
    stopTimer()

    const code = input.mode === 'source' ? input.source : input.address
    if (!code.trim()) return

    setState(prev => ({
      ...prev,
      status: 'OPENING',
      findings: [],
      closedData: null,
      totalConsumed: 0n,
      timeRemaining: 0,
      authCount: 0,
      verified,
    }))

    // POST to start audit
    fetch('/api/audit/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        language: 'solidity',
        token: 'HBAR',
        walletAddress: 'demo',
        selectedAgents: selectedAgents ?? [],
      }),
    })
      .then(res => res.json())
      .then(data => {
        if (!mountedRef.current) return
        const auditId = data.auditId
        auditIdRef.current = auditId

        setState(prev => ({
          ...prev,
          status: 'ACTIVE',
          streamId: auditId,
          deposit: BigInt(10_000_000), // 10 HBAR in micro-units
          baseRate: BigInt(100),
          effectiveRate: BigInt(100),
        }))

        // Open SSE stream
        const es = new EventSource(`/api/audit/${auditId}/status`)
        eventSourceRef.current = es

        es.addEventListener('started', (e: MessageEvent) => {
          if (!mountedRef.current) return
          try {
            const d = JSON.parse(e.data)
            setState(prev => ({ ...prev, topicId: d.topicId ?? null }))
          } catch {}
          startTimer()
        })

        es.addEventListener('agent_start', (e: MessageEvent) => {
          if (!mountedRef.current) return
          try {
            const d = JSON.parse(e.data)
            setState(prev => ({ ...prev, activeAgent: d.agent ?? null }))
          } catch {}
        })

        es.addEventListener('agent_complete', (e: MessageEvent) => {
          if (!mountedRef.current) return
          try {
            setState(prev => ({ ...prev, activeAgent: null }))
          } catch {}
        })

        es.addEventListener('payment', (e: MessageEvent) => {
          if (!mountedRef.current) return
          try {
            const d = JSON.parse(e.data)
            // Convert HBAR float to micro-units for NanoCounter display
            const microUnits = BigInt(Math.round((d.totalPaid ?? 0) * 1_000_000))
            setState(prev => ({ ...prev, totalConsumed: microUnits }))
          } catch {}
        })

        es.addEventListener('finding', (e: MessageEvent) => {
          if (!mountedRef.current) return
          try {
            const d = JSON.parse(e.data)
            const finding: AuditFinding = {
              severity: (d.severity ?? 'LOW').toUpperCase() as AuditFinding['severity'],
              title: d.title ?? 'Unknown finding',
              line: d.line ?? 0,
              description: d.description ?? '',
              agent: d.agent ?? undefined,
            }
            setState(prev => ({
              ...prev,
              findings: [...prev.findings, finding],
            }))
          } catch {}
        })

        es.addEventListener('complete', (e: MessageEvent) => {
          if (!mountedRef.current) return
          try {
            const d = JSON.parse(e.data)
            const consumedMicro = BigInt(Math.round((d.totalPaid ?? 0) * 1_000_000))
            stopTimer()
            setState(prev => ({
              ...prev,
              status: 'CLOSED',
              totalConsumed: consumedMicro,
              closedData: {
                consumed: consumedMicro,
                refunded: 0n,
                txHash: '',
              },
            }))
          } catch {}
          es.close()
        })

        es.addEventListener('error', () => {
          if (!mountedRef.current) return
          stopTimer()
          setState(prev => ({
            ...prev,
            status: 'TERMINATED',
            connected: false,
          }))
          es.close()
        })
      })
      .catch(err => {
        console.error('[Audithor] Failed to start audit:', err)
        // Fallback to demo mode
        runDemo()
      })
  }, [startTimer, stopTimer])

  // Demo mode fallback
  function runDemo() {
    setState(prev => ({
      ...prev,
      status: 'ACTIVE',
      streamId: 'demo',
      deposit: BigInt(10_000_000),
      baseRate: BigInt(100),
      effectiveRate: BigInt(100),
      findings: [],
      closedData: null,
      totalConsumed: 0n,
    }))

    startTimer()

    let consumed = 0n
    const interval = setInterval(() => {
      consumed += BigInt(100_000)
      setState(prev => ({ ...prev, totalConsumed: consumed }))
    }, 7000)

    DEMO_FINDINGS.forEach((finding, i) => {
      setTimeout(() => {
        if (!mountedRef.current) return
        setState(prev => ({
          ...prev,
          findings: [...prev.findings, finding],
        }))
      }, (i + 1) * 8000)
    })

    setTimeout(() => {
      if (!mountedRef.current) return
      clearInterval(interval)
      stopTimer()
      setState(prev => ({
        ...prev,
        status: 'CLOSED',
        closedData: { consumed, refunded: 0n, txHash: 'demo-tx' },
      }))
    }, DEMO_FINDINGS.length * 8000 + 5000)
  }

  return { ...state, runAudit }
}
