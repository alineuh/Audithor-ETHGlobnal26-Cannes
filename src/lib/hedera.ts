import {
  Client,
  PrivateKey,
  AccountId,
  TransferTransaction,
  Hbar,
  AccountBalanceQuery,
  AccountCreateTransaction,
} from "@hashgraph/sdk";

// ---------------------------------------------------------------------------
// Singleton Hedera client (testnet)
// ---------------------------------------------------------------------------

let clientInstance: Client | null = null;

export function getHederaClient(): Client {
  if (clientInstance) return clientInstance;

  const accountId = process.env.HEDERA_ACCOUNT_ID;
  const privateKey = process.env.HEDERA_PRIVATE_KEY;

  if (!accountId || !privateKey) {
    throw new Error(
      "HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY must be set in env"
    );
  }

  const client = Client.forTestnet();
  client.setOperator(
    AccountId.fromString(accountId),
    PrivateKey.fromStringECDSA(privateKey)
  );

  clientInstance = client;
  return client;
}

// ---------------------------------------------------------------------------
// Balance query
// ---------------------------------------------------------------------------

export async function getBalance(accountId: string): Promise<Hbar> {
  const client = getHederaClient();

  const balance = await new AccountBalanceQuery()
    .setAccountId(AccountId.fromString(accountId))
    .execute(client);

  return balance.hbars;
}

// ---------------------------------------------------------------------------
// Escrow account creation
// ---------------------------------------------------------------------------

export interface EscrowAccount {
  accountId: string;
  privateKey: string;
}

export async function createEscrowAccount(
  initialBalanceHbar: number
): Promise<EscrowAccount> {
  const client = getHederaClient();

  // Generate a new ECDSA key pair for the escrow account
  const escrowKey = PrivateKey.generateECDSA();

  const tx = await new AccountCreateTransaction()
    .setKey(escrowKey.publicKey)
    .setInitialBalance(new Hbar(initialBalanceHbar))
    .execute(client);

  const receipt = await tx.getReceipt(client);
  const newAccountId = receipt.accountId;

  if (!newAccountId) {
    throw new Error("Failed to create escrow account — no account ID returned");
  }

  return {
    accountId: newAccountId.toString(),
    privateKey: escrowKey.toStringRaw(),
  };
}

// ---------------------------------------------------------------------------
// HBAR transfer
// ---------------------------------------------------------------------------

export interface TransferResult {
  transactionId: string;
  status: string;
}

export async function transferHbar(
  fromAccountId: string,
  fromPrivateKey: string,
  toAccountId: string,
  amountHbar: number
): Promise<TransferResult> {
  const client = getHederaClient();

  const senderKey = PrivateKey.fromStringECDSA(fromPrivateKey);

  const tx = await new TransferTransaction()
    .addHbarTransfer(AccountId.fromString(fromAccountId), new Hbar(-amountHbar))
    .addHbarTransfer(AccountId.fromString(toAccountId), new Hbar(amountHbar))
    .freezeWith(client)
    .sign(senderKey);

  const response = await tx.execute(client);
  const receipt = await response.getReceipt(client);

  return {
    transactionId: response.transactionId.toString(),
    status: receipt.status.toString(),
  };
}

// ---------------------------------------------------------------------------
// Refund escrow → customer
// ---------------------------------------------------------------------------

export async function refundEscrow(
  escrowAccountId: string,
  escrowPrivateKey: string,
  customerAccountId: string,
  amountHbar: number
): Promise<TransferResult> {
  return transferHbar(
    escrowAccountId,
    escrowPrivateKey,
    customerAccountId,
    amountHbar
  );
}
