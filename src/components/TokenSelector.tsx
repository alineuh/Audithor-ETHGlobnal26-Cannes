"use client";

import { SupportedToken } from "@/lib/uniswap";

interface TokenSelectorProps {
  selected: SupportedToken;
  onChange: (token: SupportedToken) => void;
}

const TOKEN_OPTIONS: { token: SupportedToken; label: string; symbol: string }[] = [
  { token: "ETH", label: "ETH", symbol: "Ξ" },
  { token: "USDC", label: "USDC", symbol: "$" },
  { token: "DAI", label: "DAI", symbol: "◈" },
];

export default function TokenSelector({ selected, onChange }: TokenSelectorProps) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-300">
        Payment Token
      </label>
      <div className="flex gap-3">
        {TOKEN_OPTIONS.map(({ token, label, symbol }) => (
          <button
            key={token}
            onClick={() => onChange(token)}
            className={`px-4 py-2 rounded-lg font-medium transition-colors border-2 ${
              selected === token
                ? "border-blue-500 bg-blue-500/20 text-white"
                : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
            }`}
          >
            <span className="mr-1">{symbol}</span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
