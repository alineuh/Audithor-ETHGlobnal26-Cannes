const UNISWAP_API_BASE = "https://trade-api.gateway.uniswap.org/v1";

export const TOKENS = {
  ETH: "0x0000000000000000000000000000000000000000",
  USDC: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", // Sepolia USDC
  DAI: "0x68194a729C2450ad26072b3D33ADaCbcef39D574", // Sepolia DAI
} as const;

export type SupportedToken = keyof typeof TOKENS;

interface QuoteParams {
  tokenIn: string;
  tokenOut: string;
  amount: string;
  swapper: string;
  chainId?: number;
  slippageTolerance?: number;
}

interface ApprovalParams {
  tokenAddress: string;
  amount: string;
  walletAddress: string;
  chainId?: number;
}

async function uniswapFetch(endpoint: string, body: Record<string, unknown>) {
  const apiKey = process.env.UNISWAP_API_KEY;
  if (!apiKey) {
    throw new Error("UNISWAP_API_KEY is not set");
  }

  const response = await fetch(`${UNISWAP_API_BASE}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Uniswap API error (${response.status}): ${errorText}`);
  }

  return response.json();
}

export async function getQuote(params: QuoteParams) {
  const {
    tokenIn,
    tokenOut,
    amount,
    swapper,
    chainId = 11155111,
    slippageTolerance = 0.5,
  } = params;

  return uniswapFetch("/quote", {
    tokenIn,
    tokenOut,
    amount,
    swapper,
    chainId,
    slippageTolerance,
  });
}

export async function checkApproval(params: ApprovalParams) {
  const { tokenAddress, amount, walletAddress, chainId = 11155111 } = params;

  return uniswapFetch("/check_approval", {
    token: tokenAddress,
    amount,
    walletAddress,
    chainId,
  });
}

export async function executeSwap(
  quote: Record<string, unknown>,
  signature?: string,
  permitData?: Record<string, unknown>
) {
  const body: Record<string, unknown> = { quote };

  if (signature) {
    body.signature = signature;
  }
  if (permitData) {
    body.permitData = permitData;
  }

  return uniswapFetch("/swap", body);
}
