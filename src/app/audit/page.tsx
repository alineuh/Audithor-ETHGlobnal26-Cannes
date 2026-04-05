"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import CodeUpload from "@/components/CodeUpload";
import TokenSelector from "@/components/TokenSelector";
import { SupportedToken } from "@/lib/uniswap";
import { AgentName } from "@/agents/types";
import { AGENT_REGISTRY, AUDIT_PACKS } from "@/agents/agent-registry";

type Language = "solidity" | "java" | "python";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "solidity", label: "Solidity" },
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
];

const STANDARD_PACK = AUDIT_PACKS.find((p) => p.id === "standard")!;

export default function AuditPage() {
  const router = useRouter();
  const { address, isConnected } = useAccount();

  const [selectedToken, setSelectedToken] = useState<SupportedToken>("ETH");
  const [language, setLanguage] = useState<Language>("solidity");
  const [isStarting, setIsStarting] = useState(false);
  const [activePack, setActivePack] = useState<string>("standard");
  const [selectedAgents, setSelectedAgents] = useState<AgentName[]>(STANDARD_PACK.agents);

  const totalRate = useMemo(
    () =>
      AGENT_REGISTRY.filter((a) => selectedAgents.includes(a.id)).reduce(
        (sum, a) => sum + a.ratePerSecond,
        0
      ),
    [selectedAgents]
  );

  const handlePackClick = (packId: string) => {
    const pack = AUDIT_PACKS.find((p) => p.id === packId)!;
    setActivePack(packId);
    if (packId !== "custom") {
      setSelectedAgents([...pack.agents]);
    }
  };

  const toggleAgent = (id: AgentName) => {
    setActivePack("custom");
    setSelectedAgents((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (code: string) => {
    if (!address || selectedAgents.length === 0) return;
    setIsStarting(true);
    try {
      const res = await fetch("/api/audit/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          language,
          token: selectedToken,
          walletAddress: address,
          selectedAgents,
        }),
      });
      const data = await res.json();
      router.push(`/audit/${data.auditId}`);
    } catch (error) {
      console.error("Failed to start audit:", error);
      setIsStarting(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center gap-6">
        <h1 className="text-2xl font-bold">Connect your wallet to start an audit</h1>
        <ConnectButton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
        <h1 className="text-3xl font-bold">New Audit</h1>

        {/* Language Selector */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-300">Language</label>
          <div className="flex gap-3">
            {LANGUAGES.map(({ value, label }) => (
              <button
                key={value}
                onClick={() => setLanguage(value)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors border-2 ${
                  language === value
                    ? "border-green-500 bg-green-500/20 text-white"
                    : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Token Selector */}
        <TokenSelector selected={selectedToken} onChange={setSelectedToken} />

        {/* Agent Selection */}
        <div className="space-y-4">
          <label className="block text-sm font-medium text-gray-300">Select Agents</label>

          {/* Pack buttons */}
          <div className="flex gap-3 flex-wrap">
            {AUDIT_PACKS.map((pack) => (
              <button
                key={pack.id}
                onClick={() => handlePackClick(pack.id)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors border-2 ${
                  activePack === pack.id
                    ? "border-green-500 bg-green-500/20 text-white"
                    : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
                }`}
              >
                {pack.label}
              </button>
            ))}
          </div>

          {/* Agent list */}
          <div className="border border-gray-800 rounded-xl overflow-hidden">
            {AGENT_REGISTRY.map((agent) => {
              const checked = selectedAgents.includes(agent.id);
              return (
                <button
                  key={agent.id}
                  onClick={() => toggleAgent(agent.id)}
                  className={`w-full flex items-center gap-4 px-4 py-3 text-left transition-colors border-b border-gray-800 last:border-0 ${
                    checked ? "bg-gray-900/80" : "bg-black hover:bg-gray-900/40"
                  }`}
                >
                  {/* Checkbox */}
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center border-2 shrink-0 ${
                      checked ? "border-green-500 bg-green-500" : "border-gray-600"
                    }`}
                  >
                    {checked && (
                      <svg className="w-3 h-3 text-black" fill="currentColor" viewBox="0 0 12 12">
                        <path d="M10 3L5 8.5 2 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      </svg>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-white text-sm">{agent.label}</div>
                    <div className="text-xs text-gray-500 truncate">{agent.bestFor.join(", ")}</div>
                  </div>

                  {/* Rate */}
                  <div className="text-sm text-gray-400 shrink-0">
                    {agent.ratePerSecond.toFixed(2)} HBAR/s
                  </div>
                </button>
              );
            })}

            {/* Validator row — always included */}
            <div className="flex items-center gap-4 px-4 py-3 bg-black/60 border-t border-gray-800">
              <div className="w-5 h-5 rounded flex items-center justify-center border-2 border-green-500/50 shrink-0">
                <svg className="w-3 h-3 text-green-500" fill="currentColor" viewBox="0 0 12 12">
                  <path d="M10 3L5 8.5 2 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-gray-400 text-sm">Validator Agent</div>
                <div className="text-xs text-gray-600">always included — deduplicates & confirms findings</div>
              </div>
              <div className="text-sm text-green-600 shrink-0">free (Groq)</div>
            </div>
          </div>

          {/* Total rate + validation */}
          <div className="flex items-center justify-between px-1">
            {selectedAgents.length === 0 ? (
              <p className="text-sm text-red-400">Select at least one agent</p>
            ) : (
              <p className="text-sm text-gray-500">{selectedAgents.length} agent{selectedAgents.length > 1 ? "s" : ""} selected</p>
            )}
            <p className="text-sm font-medium text-white">
              Total: <span className="text-green-400">{totalRate.toFixed(2)} HBAR/s</span>
            </p>
          </div>
        </div>

        {/* Code Upload */}
        <CodeUpload
          onCodeSubmit={handleSubmit}
          disabled={isStarting || selectedAgents.length === 0}
        />

        {isStarting && (
          <div className="text-center text-gray-400 animate-pulse">Starting audit...</div>
        )}
      </div>
    </div>
  );
}
