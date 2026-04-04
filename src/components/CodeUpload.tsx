"use client";

import { useState, useRef } from "react";

interface CodeUploadProps {
  onCodeSubmit: (code: string) => void;
  disabled?: boolean;
}

export default function CodeUpload({ onCodeSubmit, disabled }: CodeUploadProps) {
  const [code, setCode] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setCode(content);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-gray-300">
        Paste your code or upload a file
      </label>

      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Paste your smart contract or source code here..."
        className="w-full h-64 bg-gray-900 text-green-400 font-mono text-sm p-4 rounded-lg border border-gray-700 focus:border-blue-500 focus:outline-none resize-none"
      />

      <div className="flex items-center gap-4">
        <input
          ref={fileInputRef}
          type="file"
          accept=".sol,.java,.py,.js,.ts"
          onChange={handleFileUpload}
          className="text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-gray-800 file:text-white hover:file:bg-gray-700 file:cursor-pointer"
        />

        <button
          onClick={() => onCodeSubmit(code)}
          disabled={!code.trim() || disabled}
          className="ml-auto px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Start Audit
        </button>
      </div>
    </div>
  );
}
