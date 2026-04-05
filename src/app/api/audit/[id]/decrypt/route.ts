import { NextRequest, NextResponse } from "next/server";
import { decryptResults } from "@/lib/chainlink-cre";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { encrypted, auditId, customerAddress } = await req.json();

    if (!encrypted || !auditId || !customerAddress) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Decrypt using CRE AES-256-GCM (same key derivation as encryption)
    const findings = decryptResults(encrypted, auditId, customerAddress);

    return NextResponse.json({ findings });
  } catch (error) {
    console.error("[audit/decrypt] Error:", error);
    return NextResponse.json(
      { error: "Decryption failed — invalid key or corrupted data" },
      { status: 500 }
    );
  }
}
