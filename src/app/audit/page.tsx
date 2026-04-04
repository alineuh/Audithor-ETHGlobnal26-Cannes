"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { ConnectButton } from "@/components/ConnectButton";
import CodeUpload from "@/components/CodeUpload";
import TokenSelector from "@/components/TokenSelector";
import { SupportedToken } from "@/lib/uniswap";

type Language = "solidity" | "java" | "python";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "solidity", label: "Solidity" },
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
];

export default function AuditPage() {
  const router = useRouter();
  const { address, isConnected } = useAccount();

  const [selectedToken, setSelectedToken] = useState<SupportedToken>("ETH");
  const [language, setLanguage] = useState<Language>("solidity");
  const [isStarting, setIsStarting] = useState(false);

  const handleSubmit = async (code: string) => {
    if (!address) return;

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
          <label className="block text-sm font-medium text-gray-300">
            Language
          </label>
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

        {/* Code Upload */}
        <CodeUpload onCodeSubmit={handleSubmit} disabled={isStarting} />

        {isStarting && (
          <div className="text-center text-gray-400 animate-pulse">
            Starting audit...
          </div>
        )}
      </div>
    </div>
  );
}
