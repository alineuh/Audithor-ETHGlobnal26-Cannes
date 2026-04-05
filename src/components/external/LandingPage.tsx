"use client";
import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import AudithorLogo from '@/components/external/AudithorLogo';
import ClickSpark from '@/components/external/ClickSpark';
import PillNav from '@/components/external/PillNav';
import { BsShieldLock, BsLightningCharge, BsArrowRepeat, BsLink45Deg, BsCurrencyExchange } from 'react-icons/bs';
import { SiChainlink } from 'react-icons/si';
import { TbHexagonLetterH, TbRobot } from 'react-icons/tb';
import { IoCheckmark, IoClose } from 'react-icons/io5';

const RippleGrid = dynamic(() => import('@/components/external/RippleGrid'), { ssr: false });

/* ── Animated counter hook ── */
function useCountUp(target: number, duration = 1800, start = false) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    let startTime: number;
    const step = (ts: number) => {
      if (!startTime) startTime = ts;
      const progress = Math.min((ts - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.floor(eased * target));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [start, target, duration]);
  return value;
}

/* ── Intersection observer hook ── */
function useVisible(threshold = 0.2) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) setVisible(true); },
      { threshold }
    );
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return { ref, visible };
}

/* ── KPI Card ── */
function KpiCard({ value, suffix, label, sub }: {
  value: number; suffix: string; label: string; sub: string;
}) {
  const { ref, visible } = useVisible();
  const count = useCountUp(value, 1600, visible);
  return (
    <div ref={ref} style={{
      textAlign: 'center', padding: '28px 20px',
      background: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: 0,
    }}>
      <div style={{
        fontSize: 48, fontWeight: 900, lineHeight: 1,
        fontFamily: "'Times New Roman', Times, serif", letterSpacing: '-0.04em',
        background: 'linear-gradient(135deg, #60a5fa, #2563eb)',
        WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
      }}>
        {count}{suffix}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 10 }}>{label}</div>
      <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{sub}</div>
    </div>
  );
}

/* ── Feature Card ── */
function FeatureCard({ icon, title, desc, tag }: {
  icon: React.ReactNode; title: string; desc: string; tag?: string;
}) {
  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 0,
        padding: '24px 20px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <span style={{ flexShrink: 0, display: 'flex' }}>{icon}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{title}</div>
          {tag && (
            <span style={{
              fontSize: 9, fontWeight: 700, padding: '2px 7px',
              background: '#eff6ff', color: '#2563eb',
              border: '1px solid #bfdbfe', borderRadius: 0,
              letterSpacing: '0.06em',
            }}>{tag}</span>
          )}
        </div>
      </div>
      <div style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6 }}>{desc}</div>
    </div>
  );
}

/* ── Architecture Diagram ── */
function ArchDiagram() {
  return (
    <div style={{
      background: '#f8fafc',
      border: '1px solid #e2e8f0',
      borderRadius: 0, padding: '32px 24px',
    }}>
      {/* Top: Dashboard */}
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div style={{
          display: 'inline-block',
          background: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: 0, padding: '10px 32px',
          fontSize: 13, fontWeight: 700, color: '#2563eb',
        }}>
          Unified Dashboard — Real-time Findings & Audit Proof
        </div>
      </div>

      {/* Vertical line */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 0 }}>
        <div style={{ width: 1, height: 24, background: '#bfdbfe' }}/>
      </div>

      {/* Center: ASPM */}
      <div style={{ textAlign: 'center', marginBottom: 0 }}>
        <div style={{
          display: 'inline-block',
          background: '#eff6ff',
          border: '2px solid #2563eb',
          borderRadius: 0, padding: '14px 48px',
          fontSize: 15, fontWeight: 800, color: '#0f172a',
        }}>
          Audithor Security Engine
        </div>
      </div>

      {/* Connector lines */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 120, margin: '0 0 0 0' }}>
        {['', '', ''].map((_, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ width: 1, height: 28, background: '#bfdbfe' }}/>
          </div>
        ))}
      </div>

      {/* AI Powered layer */}
      <div style={{ textAlign: 'center', marginBottom: 0 }}>
        <div style={{
          display: 'inline-block',
          background: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: 0, padding: '10px 48px',
          fontSize: 13, fontWeight: 700, color: '#2563eb',
        }}>
          AI-Powered — 7 Agents across 2 Auto-Detected Pipelines
        </div>
      </div>

      {/* Auto-detect note */}
      <div style={{ textAlign: 'center', margin: '10px 0 0' }}>
        <span style={{
          fontSize: 13, color: '#64748b',
          fontFamily: 'JetBrains Mono, monospace',
          fontStyle: 'italic',
        }}>
          Pipeline auto-detected from your code — no configuration needed
        </span>
      </div>

      {/* 3 columns lines */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, margin: '0' }}>
        {[0,1,2].map(i => (
          <div key={i} style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: 1, height: 28, background: '#bfdbfe' }}/>
          </div>
        ))}
      </div>

      {/* 3 bottom cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        {[
          {
            title: 'Smart Contract Pipeline',
            items: ['StaticAgent — pattern & AST', 'SemanticAgent — contextual reasoning', 'Parallel execution', 'ValidatorAgent (Llama 3.3 70B)'],
          },
          {
            title: 'Classic Code Pipeline',
            items: ['InjectionAgent (DeepSeek-V3)', 'AuthAgent (Gemini 1.5 Flash)', 'CryptoAgent (DeepSeek-V3)', 'DataLeakAgent (Gemini 1.5 Flash)', 'Sequential execution'],
          },
          {
            title: 'Trust & Delivery',
            items: ['Chainlink TEE delivery', 'Hedera HCS audit proof', 'World ID verification', 'Audit certification'],
          },
        ].map(col => (
          <div key={col.title} style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 0, padding: '16px 14px',
          }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#2563eb', marginBottom: 12 }}>
              {col.title}
            </div>
            {col.items.map(item => (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
                <span style={{ color: '#2563eb', fontSize: 13, flexShrink: 0 }}>·</span>
                <span style={{ fontSize: 13, color: '#64748b' }}>{item}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Bottom stats bar */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 0, marginTop: 24,
        background: '#eff6ff',
        border: '1px solid #e2e8f0',
        borderRadius: 0, overflow: 'hidden',
      }}>
        {[
          { num: '$0.01', label: 'Minimum scan cost' },
          { num: '60s', label: 'Max scan duration' },
          { num: '7', label: 'AI agents' },
          { num: '∞', label: 'CI/CD scans per day' },
        ].map((s, i) => (
          <div key={s.label} style={{
            padding: '16px 12px', textAlign: 'center',
            borderRight: i < 3 ? '1px solid #e2e8f0' : 'none',
          }}>
            <div style={{
              fontSize: 20, fontWeight: 900,
              fontFamily: 'JetBrains Mono, monospace',
              color: '#2563eb',
            }}>{s.num}</div>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Pricing Card ── */
function PricingCard({ name, model, price, features, recommended, color }: {
  name: string; model: string; price: string;
  features: string[]; recommended?: boolean; color: string;
}) {
  return (
    <div
      style={{
        background: recommended ? '#eff6ff' : '#ffffff',
        border: recommended ? '2px solid #2563eb' : '1px solid #e2e8f0',
        borderRadius: 0,
        padding: '24px 20px',
        position: 'relative',
      }}
    >
      {recommended && (
        <div style={{
          position: 'absolute', top: -12, left: '50%',
          transform: 'translateX(-50%)',
          background: '#2563eb', color: 'white',
          fontSize: 10, fontWeight: 700,
          padding: '3px 12px', borderRadius: 0,
          letterSpacing: '0.08em', whiteSpace: 'nowrap',
        }}>RECOMMENDED</div>
      )}
      <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{name}</div>
      <div style={{ fontSize: 13, color: '#64748b', fontFamily: 'JetBrains Mono, monospace', marginBottom: 16 }}>{model}</div>
      <div style={{
        fontSize: 28, fontWeight: 900,
        fontFamily: 'JetBrains Mono, monospace',
        color, lineHeight: 1, marginBottom: 4,
      }}>{price}</div>
      <div style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>per second of compute</div>
      {features.map(f => (
        <div key={f} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'flex-start' }}>
          <span style={{ color: '#2563eb', flexShrink: 0, marginTop: 1 }}>—</span>
          <span style={{ fontSize: 14, color: '#64748b' }}>{f}</span>
        </div>
      ))}
    </div>
  );
}

/* ── MAIN COMPONENT ── */
export default function LandingPage({ onLaunch }: { onLaunch: () => void }) {
  const [ctaHovered, setCtaHovered] = useState(false);

  return (
    <div style={{
      background: '#ffffff',
      backgroundImage: 'linear-gradient(rgba(226,232,240,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(226,232,240,0.5) 1px, transparent 1px)',
      backgroundSize: '40px 40px',
      backgroundAttachment: 'fixed',
      color: '#0f172a',
      fontFamily: "'Times New Roman', Times, serif",
      overflowY: 'auto',
      overflowX: 'hidden',
    }}>
      {/* Logo */}
      <div style={{ padding: '20px 48px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <AudithorLogo size={36} />
        <span style={{ fontSize: 28, fontWeight: 800, fontFamily: "'Times New Roman', Times, serif" }}>
          <span style={{ color: '#2563eb' }}>Audi</span>
          <span style={{ color: '#1e3a5f' }}>thor</span>
        </span>
      </div>

      {/* ── HERO ── */}
      <section style={{
        position: 'relative', minHeight: '90vh',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '80px 48px 60px', paddingTop: 120, textAlign: 'center',
        overflow: 'hidden',
      }}>

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 820 }}>
          <h1 style={{
            fontSize: 'clamp(36px, 6vw, 68px)',
            fontWeight: 900, letterSpacing: '-0.04em',
            lineHeight: 1.1, marginBottom: 24,
            color: '#0f172a',
          }}>
            Smart contract security,<br/>
            <span style={{
              background: 'linear-gradient(135deg, #60a5fa, #2563eb)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>paid by the second.</span>
          </h1>

          <p style={{
            fontSize: 17, color: '#64748b', lineHeight: 1.7,
            maxWidth: 560, margin: '0 auto 40px',
          }}>
            AI-powered vulnerability scanning on Hedera. Confidential report delivery via Chainlink TEE.
            Pay exactly for what you use — from <strong style={{ color: '#2563eb' }}>$0.01 per scan</strong>.
          </p>

          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            <ClickSpark sparkColor="#3b82f6" sparkCount={10} sparkRadius={28} sparkSize={7}>
              <button
                onClick={onLaunch}
                onMouseEnter={() => setCtaHovered(true)}
                onMouseLeave={() => setCtaHovered(false)}
                style={{
                  background: '#2563eb',
                  color: 'white', border: 'none', borderRadius: 0,
                  padding: '16px 40px', fontSize: 16, fontWeight: 800,
                  cursor: 'pointer', fontFamily: "'Times New Roman', Times, serif",
                  boxShadow: ctaHovered
                    ? '0 8px 24px rgba(37,99,235,0.4)'
                    : '0 4px 12px rgba(37,99,235,0.3)',
                  transform: ctaHovered ? 'translateY(-2px)' : 'none',
                  transition: 'all 0.2s',
                  position: 'relative', zIndex: 1,
                }}>
                Launch an Analysis
              </button>
            </ClickSpark>

            <a href="#architecture" style={{
              background: 'transparent',
              color: '#2563eb',
              border: '1px solid #cbd5e1',
              borderRadius: 0, padding: '16px 32px',
              fontSize: 16, fontWeight: 700,
              cursor: 'pointer', fontFamily: "'Times New Roman', Times, serif",
              textDecoration: 'none',
              transition: 'all 0.2s',
            }}>
              See how it works →
            </a>
          </div>

        </div>
      </section>

      {/* ── KPI MARKET ── */}
      <section style={{
        padding: '80px 64px',
        background: '#f8fafc',
        borderTop: '1px solid #e2e8f0',
        borderBottom: '1px solid #e2e8f0',
      }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 64, alignItems: 'start' }}>

          {/* Left: title */}
          <div>
            <div style={{ fontSize: 11, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 16 }}>
              WHY IT MATTERS
            </div>
            <h2 style={{ fontSize: 36, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1.15, color: '#0f172a', marginBottom: 20 }}>
              Web3 security is broken.
            </h2>
            <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.7 }}>
              Every year, billions are lost to smart contract vulnerabilities that could have been caught.
              The tools to prevent this exist — but they're inaccessible, slow, and expensive.
              Audithor changes that.
            </p>
          </div>

          {/* Right: 2x2 big number grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { num: '$2.2B', label: 'Stolen in 2024', sub: 'via smart contract vulnerabilities' },
              { num: '85%', label: 'Were preventable', sub: 'exploited known vulnerability patterns' },
              { num: '$500M', label: 'Audit market 2024', sub: 'growing 35% year over year' },
              { num: '15,000+', label: 'Active Web3 projects', sub: 'deploying smart contracts today' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 0,
                  padding: '32px 28px',
                }}
              >
                <div style={{
                  fontSize: 52,
                  fontWeight: 900,
                  letterSpacing: '-0.04em',
                  lineHeight: 1,
                  color: '#0f172a',
                  fontFamily: "'Times New Roman', Times, serif",
                  marginBottom: 16,
                }}>{kpi.num}</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>{kpi.label}</div>
                <div style={{ fontSize: 15, color: '#94a3b8', lineHeight: 1.5 }}>{kpi.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── AUDITHOR NUMBERS ── */}
      <section style={{
        padding: '80px 64px',
        background: '#ffffff',
      }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 14 }}>
              AUDITHOR BY THE NUMBERS
            </div>
            <h2 style={{ fontSize: 36, fontWeight: 900, letterSpacing: '-0.03em', color: '#0f172a' }}>
              Fast, cheap, and <span style={{ background: 'linear-gradient(135deg, #60a5fa, #2563eb)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>verifiable.</span>
            </h2>
          </div>

          {/* 4 stats in a row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: '#e2e8f0', borderRadius: 0, overflow: 'hidden' }}>
            {[
              { num: '$0.01', label: 'Minimum scan cost', sub: 'vs $15,000+ traditional' },
              { num: '60s', label: 'Max scan duration', sub: 'vs 4-8 weeks traditional' },
              { num: '7', label: 'AI Agents', sub: 'across 2 auto-detected pipelines' },
              { num: '86%', label: 'Gross margin', sub: 'on pay-per-scan revenue' },
            ].map(stat => (
              <div key={stat.label} style={{
                padding: '40px 28px',
                background: '#ffffff',
                textAlign: 'center',
              }}>
                <div style={{
                  fontSize: 48, fontWeight: 900,
                  letterSpacing: '-0.04em', lineHeight: 1,
                  background: 'linear-gradient(135deg, #60a5fa, #2563eb)',
                  WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                  marginBottom: 14, fontFamily: "'Times New Roman', Times, serif",
                }}>{stat.num}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>{stat.label}</div>
                <div style={{ fontSize: 13, color: '#94a3b8' }}>{stat.sub}</div>
              </div>
            ))}
          </div>

          {/* 3 sponsor blocks */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginTop: 16 }}>
            {[
              {
                logo: <TbHexagonLetterH size={20} color="#2563eb"/>, name: 'Hedera',
                prize: '$2,500', track: 'Tokenization + No Solidity',
                desc: 'Immutable audit proof via HCS. Nanopayments at 10,000 TPS. Governed by IBM, Google, Deutsche Bank.',
                color: '#2563eb',
              },
              {
                logo: <SiChainlink size={20} color="#2563eb"/>, name: 'Chainlink CRE',
                prize: '$2,000', track: 'Confidential HTTP',
                desc: 'Audit report delivered encrypted inside a TEE enclave. Tamper-proof. Unreadable by anyone in transit.',
                color: '#60a5fa',
              },
              {
                logo: <BsCurrencyExchange size={20} color="#2563eb"/>, name: 'Uniswap',
                prize: '$5,000', track: 'Best API Integration',
                desc: 'Pay in any ERC-20 token. Uniswap routes automatically. No pre-buying required. Zero friction.',
                color: '#9333ea',
              },
            ].map(s => (
              <div
                key={s.name}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 0,
                  padding: '24px 20px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ display: 'flex' }}>{s.logo}</span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{s.name}</span>
                  </div>
                  <div style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: 0, padding: '3px 8px',
                    fontSize: 11, fontWeight: 700, color: '#2563eb',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}>{s.prize}</div>
                </div>
                <div style={{ fontSize: 13, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.08em', marginBottom: 10 }}>
                  {s.track}
                </div>
                <div style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6 }}>{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT COMPARES ── */}
      <section style={{ padding: '72px 48px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div style={{ fontSize: 11, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 12 }}>
              WHY AUDITHOR
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a' }}>
              Traditional audits vs <span style={{ color: '#2563eb' }}>Audithor</span>
            </h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
            {[
              { label: 'Traditional Audit', price: '$15,000+', time: '4-8 weeks', proof: <><IoClose color="#ef4444" size={16}/> PDF email</>, continuous: <><IoClose color="#ef4444" size={16}/> One-time</>, color: '#ef4444', dim: true },
              { label: 'Audithor Pro', price: '$0.01–$15', time: '30–120 seconds', proof: <><IoCheckmark color="#10b981" size={16}/> Chainlink TEE</>, continuous: <><IoCheckmark color="#10b981" size={16}/> Every deploy</>, color: '#2563eb', dim: false },
              { label: 'Open Source Tools', price: 'Free', time: 'Instant', proof: <><IoClose color="#ef4444" size={16}/> Local only</>, continuous: <><IoCheckmark color="#10b981" size={16}/> CI/CD</>, color: '#f59e0b', dim: true },
            ].map(row => (
              <div key={row.label} style={{
                padding: '24px 20px',
                background: row.dim ? '#f8fafc' : '#eff6ff',
                border: row.dim ? '1px solid #e2e8f0' : '2px solid #2563eb',
                borderRadius: 0,
              }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: row.color, marginBottom: 20 }}>{row.label}</div>
                {[
                  { k: 'Cost', v: row.price },
                  { k: 'Speed', v: row.time },
                  { k: 'Confidential report', v: row.proof },
                  { k: 'Continuous scanning', v: row.continuous },
                ].map(item => (
                  <div key={item.k} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 0',
                    borderBottom: '1px solid #f1f5f9',
                  }}>
                    <span style={{ color: '#64748b', fontSize: 13 }}>{item.k}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#0f172a', fontWeight: 600, fontSize: 14 }}>{item.v}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section id="features" style={{
        padding: '72px 48px',
        background: '#f8fafc',
        borderTop: '1px solid #e2e8f0',
      }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div style={{ fontSize: 11, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 12 }}>
              FEATURES
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a' }}>
              Everything you need to secure your contracts
            </h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
            <FeatureCard icon={<BsLightningCharge size={20} color="#2563eb"/>} title="Per-second streaming" tag="UNIQUE"
              desc="Pay exactly for the compute time used. 34 seconds of scan = 34 seconds billed. Automatic refund of the unused deposit onchain." />
            <FeatureCard icon={<BsShieldLock size={20} color="#2563eb"/>} title="Confidential delivery"
              desc="Your audit report travels encrypted inside a Chainlink TEE enclave. Nobody can intercept or read it in transit — not even Chainlink." />
            <FeatureCard icon={<TbHexagonLetterH size={20} color="#2563eb"/>} title="Immutable proof"
              desc="Every audit hash is inscribed permanently on Hedera Consensus Service. Verifiable by investors, regulators, and users — forever." />
            <FeatureCard icon={<BsCurrencyExchange size={20} color="#2563eb"/>} title="Pay with any token"
              desc="Uniswap routes your ETH, USDC, DAI or any ERC-20 automatically to the settlement token. No pre-buying, zero friction." />
            <FeatureCard icon={<TbRobot size={20} color="#2563eb"/>} title="7 specialized agents" tag="AI"
              desc="Two auto-detected pipelines: Smart Contract (Static + Semantic + Validator in parallel) and Classic Code (Injection → Auth → Crypto → DataLeak → Validator sequentially). No configuration needed." />
            <FeatureCard icon={<BsArrowRepeat size={20} color="#2563eb"/>} title="CI/CD integration"
              desc="Scan at every deploy. If a CRITICAL vulnerability is detected, the pipeline is blocked. Build a verifiable audit history over time." />
          </div>
        </div>
      </section>

      {/* ── ARCHITECTURE ── */}
      <section id="architecture" style={{ padding: '72px 48px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div style={{ fontSize: 11, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 12 }}>
              ARCHITECTURE
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a' }}>
              How Audithor works
            </h2>
            <p style={{ fontSize: 14, color: '#64748b', marginTop: 12, maxWidth: 560, margin: '12px auto 0' }}>
              Three sponsor technologies, one cohesive security product.
            </p>
          </div>
          <ArchDiagram />
        </div>
      </section>

      {/* ── PRICING ── */}
      <section id="pricing" style={{
        padding: '72px 48px',
        background: '#f8fafc',
        borderTop: '1px solid #e2e8f0',
      }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div style={{ fontSize: 11, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 12 }}>
              PRICING
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a' }}>
              Choose your AI agent
            </h2>
            <p style={{ fontSize: 14, color: '#64748b', marginTop: 12 }}>
              5 specialized agents across 2 auto-detected pipelines. The nanopayment stream pays each LLM directly.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>

            {/* Row 1: 2 DeepSeek agents */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>InjectionAgent</span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#60a5fa', background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.2)', borderRadius: 0, padding: '2px 8px' }}>DeepSeek-V3</span>
              </div>
              <div style={{ fontSize: 13, color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', marginBottom: 14 }}>Web APIs · Backend services · Database layers</div>
              {['SQL Injection — string concatenation in queries', 'Command Injection — exec(), spawn(), eval()', 'XSS — unescaped output, innerHTML', 'SSRF — HTTP requests from user input', 'Template Injection — Jinja2, Handlebars', 'Path Traversal — ../ in file access'].map(f => (
                <div key={f} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                  <span style={{ color: '#2563eb', flexShrink: 0, fontSize: 13 }}>—</span>
                  <span style={{ fontSize: 13, color: '#64748b' }}>{f}</span>
                </div>
              ))}
            </div>

            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>CryptoAgent</span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#60a5fa', background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.2)', borderRadius: 0, padding: '2px 8px' }}>DeepSeek-V3</span>
              </div>
              <div style={{ fontSize: 13, color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', marginBottom: 14 }}>Any codebase handling secrets or encryption</div>
              {['Hardcoded secrets — API keys, tokens in source', 'Weak hashing — MD5/SHA1, missing salt', 'Insecure PRNG — Math.random() for tokens', 'Weak encryption — ECB mode, reused IV', 'Key management — unprotected env vars', 'TLS/certificate — verify=False, rejectUnauthorized'].map(f => (
                <div key={f} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                  <span style={{ color: '#2563eb', flexShrink: 0, fontSize: 13 }}>—</span>
                  <span style={{ fontSize: 13, color: '#64748b' }}>{f}</span>
                </div>
              ))}
            </div>

            {/* Row 2: 2 Gemini agents */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>AuthAgent</span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#34d399', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', borderRadius: 0, padding: '2px 8px' }}>Gemini 1.5 Flash</span>
              </div>
              <div style={{ fontSize: 13, color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', marginBottom: 14 }}>Auth systems · APIs with user roles · OAuth flows</div>
              {['JWT misconfiguration — alg:none, weak secret', 'IDOR — resource access without ownership check', 'Broken Access Control — missing role checks', 'Session Management — tokens not invalidated', 'OAuth/OIDC flaws — missing state, redirect_uri', 'Privilege Escalation — role modification client-side'].map(f => (
                <div key={f} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                  <span style={{ color: '#10b981', flexShrink: 0, fontSize: 13 }}>—</span>
                  <span style={{ fontSize: 13, color: '#64748b' }}>{f}</span>
                </div>
              ))}
            </div>

            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>DataLeakAgent</span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#34d399', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', borderRadius: 0, padding: '2px 8px' }}>Gemini 1.5 Flash</span>
              </div>
              <div style={{ fontSize: 13, color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', marginBottom: 14 }}>APIs · Services handling PII or financial data</div>
              {['Sensitive data in logs — passwords, PII plaintext', 'Overpermissive CORS — Allow-Origin: * on auth routes', 'Information disclosure — stack traces in prod', 'Insecure data at rest — unencrypted in DB or files', 'HTTP vs HTTPS — hardcoded http://, missing HSTS', 'Cache-Control — missing headers on sensitive responses'].map(f => (
                <div key={f} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                  <span style={{ color: '#10b981', flexShrink: 0, fontSize: 13 }}>—</span>
                  <span style={{ fontSize: 13, color: '#64748b' }}>{f}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Row 3: ValidatorAgent — full width */}
          <div style={{
            background: '#eff6ff',
            border: '2px solid #2563eb',
            borderRadius: 0, padding: '24px 28px',
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start',
            marginBottom: 40,
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>ValidatorAgent</span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#a78bfa', background: 'rgba(167,139,250,0.08)', border: '1px solid rgba(167,139,250,0.2)', borderRadius: 0, padding: '2px 8px' }}>Groq / Llama 3.3 70B</span>
                <span style={{ fontSize: 9, fontWeight: 700, background: '#2563eb', color: 'white', borderRadius: 0, padding: '2px 8px', letterSpacing: '0.06em' }}>SHARED · RUNS LAST</span>
              </div>
              <div style={{ fontSize: 13, color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace', marginBottom: 14 }}>Both pipelines · Smart contract + Classic code</div>
              <div style={{ fontSize: 14, color: '#64748b', lineHeight: 1.7 }}>
                The ValidatorAgent runs after all other agents complete. It cross-references findings from all pipelines, eliminates duplicates and false positives, generates PoC sketches, and promotes severity based on combined context.
              </div>
            </div>
            <div>
              {['Deduplication — cross-agent finding correlation', 'False positive filtering — domain-aware judgment', 'PoC sketch generation — per validated finding', 'Severity promotion — based on combined context', 'Pipeline-aware — adapts to smart contract vs classic', 'Final AuditFinding[] output — clean, actionable'].map(f => (
                <div key={f} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <span style={{ color: '#a78bfa', flexShrink: 0, fontSize: 13, marginTop: 2 }}>—</span>
                  <span style={{ fontSize: 14, color: '#64748b' }}>{f}</span>
                </div>
              ))}
            </div>
          </div>
          {/* Criticality bonuses */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 0, padding: '20px 24px',
          }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', letterSpacing: '0.1em', marginBottom: 14 }}>
              CRITICALITY BONUSES — ALL TIERS
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              {[
                { sev: 'CRITICAL', bonus: '+$0.05', color: '#ef4444', cvss: '9.0–10.0' },
                { sev: 'HIGH', bonus: '+$0.02', color: '#f97316', cvss: '7.0–8.9' },
                { sev: 'MEDIUM', bonus: '+$0.005', color: '#f59e0b', cvss: '4.0–6.9' },
                { sev: 'LOW', bonus: '+$0.001', color: '#3b82f6', cvss: '0.1–3.9' },
              ].map(s => (
                <div key={s.sev} style={{ textAlign: 'center', padding: '12px', background: '#ffffff', borderRadius: 0, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: s.color, letterSpacing: '0.08em', marginBottom: 6 }}>{s.sev}</div>
                  <div style={{ fontSize: 18, fontWeight: 900, color: s.color, fontFamily: 'JetBrains Mono, monospace' }}>{s.bonus}</div>
                  <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>CVSS {s.cvss}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA BOTTOM ── */}
      <section style={{
        padding: '80px 48px',
        textAlign: 'center',
        borderTop: '1px solid #e2e8f0',
      }}>
        <div style={{ maxWidth: 600, margin: '0 auto' }}>
          <h2 style={{ fontSize: 36, fontWeight: 900, letterSpacing: '-0.03em', marginBottom: 16, color: '#0f172a' }}>
            Ready to secure your contracts?
          </h2>
          <p style={{ fontSize: 15, color: '#64748b', marginBottom: 40 }}>
            From $0.01 per scan. No subscription required. Pay only for what you use.
          </p>
          <ClickSpark sparkColor="#3b82f6" sparkCount={12} sparkRadius={32} sparkSize={8}>
            <button onClick={onLaunch} style={{
              background: '#2563eb',
              color: 'white', border: 'none', borderRadius: 0,
              padding: '18px 56px', fontSize: 17, fontWeight: 800,
              cursor: 'pointer', fontFamily: "'Times New Roman', Times, serif",
              boxShadow: '0 4px 12px rgba(37,99,235,0.3)',
              position: 'relative', zIndex: 1,
              letterSpacing: '-0.01em',
            }}>Launch an Analysis</button>
          </ClickSpark>
          <div style={{ display: 'flex', gap: 32, justifyContent: 'center', marginTop: 40 }}>
            {[
              { num: '$9,500', label: 'Prize pool targeted' },
              { num: '3', label: 'Sponsor integrations' },
              { num: '100%', label: 'On testnet' },
            ].map(s => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#2563eb', fontFamily: 'JetBrains Mono, monospace' }}>{s.num}</div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer style={{
        padding: '24px 48px',
        borderTop: '1px solid #e2e8f0',
        display: 'flex', alignItems: 'center', gap: 16,
      }}>
        <AudithorLogo size={22}/>
        <span style={{ fontSize: 13, fontWeight: 700 }}>
          <span style={{ color: '#2563eb' }}>Audi</span><span style={{ color: '#1e3a5f' }}>thor</span>
        </span>
        <div style={{ flex: 1 }}/>
        <span style={{ fontSize: 13, color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace' }}>
          Hedera · Chainlink · Uniswap
        </span>
      </footer>
    </div>
  );
}
