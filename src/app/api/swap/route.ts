import { NextRequest, NextResponse } from "next/server";
import {
  getQuote,
  checkApproval,
  executeSwap,
  TOKENS,
  type SupportedToken,
} from "@/lib/uniswap";

function resolveTokenAddress(token: string): string {
  const upper = token.toUpperCase();
  if (upper in TOKENS) {
    return TOKENS[upper as SupportedToken];
  }
  // Assume it's already an address
  return token;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, ...params } = body;

    switch (action) {
      case "quote": {
        const { tokenIn, tokenOut, amount, swapper, chainId } = params;
        const result = await getQuote({
          tokenIn: resolveTokenAddress(tokenIn),
          tokenOut: resolveTokenAddress(tokenOut),
          amount,
          swapper,
          chainId,
        });
        return NextResponse.json(result);
      }

      case "check_approval": {
        const { tokenAddress, amount, walletAddress, chainId } = params;
        const result = await checkApproval({
          tokenAddress: resolveTokenAddress(tokenAddress),
          amount,
          walletAddress,
          chainId,
        });
        return NextResponse.json(result);
      }

      case "swap": {
        const { quote, signature, permitData } = params;
        const result = await executeSwap(quote, signature, permitData);
        return NextResponse.json(result);
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error occurred";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
