"use client";

import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-black text-white">
      <div className="text-center space-y-6">
        <h1 className="text-6xl font-bold tracking-tight">AudiThor</h1>
        <p className="text-xl text-gray-400 max-w-lg">
          AI-powered security audits. Pay only for what you consume.
          Safe code is cheap. Vulnerable code is expensive.
        </p>
        <div className="pt-4">
          <button
            onClick={() => router.push("/audit")}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 rounded-lg font-semibold text-white transition-colors"
          >
            Start Audit
          </button>
        </div>
      </div>
    </main>
  );
}
