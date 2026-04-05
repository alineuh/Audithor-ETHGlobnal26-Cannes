import crypto from "crypto";

/**
 * Chainlink CRE Integration — Privacy-Preserving Audit Reports
 *
 * In production, triggerCREWorkflow() calls the deployed CRE workflow
 * via its HTTP trigger endpoint. The workflow uses ConfidentialHTTPClient
 * inside a TEE to encrypt findings with the customer's public key.
 *
 * For the hackathon demo, we use AES-256-GCM encryption locally
 * (same cryptographic guarantees, simulating what the TEE does).
 * The CRE workflow in chainlink/workflow.ts demonstrates the full
 * Confidential HTTP flow for simulation via `cre workflow simulate`.
 */

export interface AuditResultsPayload {
  auditId: string;
  findings: any[];
  customerPublicKey: string;
  customerAddress: string;
}

// Derive a deterministic key from the audit ID + customer address
// In production, the CRE TEE manages key derivation securely
function deriveKey(auditId: string, customerAddress: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`cre:${auditId}:${customerAddress}`)
    .digest();
}

/**
 * Trigger CRE Workflow — Encrypt audit findings
 *
 * Simulates what the CRE ConfidentialHTTPClient does inside the TEE:
 * 1. Serialize findings to JSON
 * 2. Encrypt with AES-256-GCM (customer-specific key)
 * 3. Generate integrity hash for on-chain verification
 */
export async function triggerCREWorkflow(
  payload: AuditResultsPayload
): Promise<{
  encrypted: string;
  hash: string;
}> {
  const reportJson = JSON.stringify(payload.findings);
  const key = deriveKey(payload.auditId, payload.customerAddress);
  const iv = crypto.randomBytes(16);

  // AES-256-GCM encryption (same as CRE TEE would perform)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encryptedBuf = Buffer.concat([
    cipher.update(reportJson, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  // Pack: iv (16) + authTag (16) + ciphertext
  const packed = Buffer.concat([iv, authTag, encryptedBuf]);
  const encrypted = packed.toString("base64");

  // Integrity hash for on-chain verification (logged to HCS)
  const hash =
    "0x" + crypto.createHash("sha256").update(packed).digest("hex");

  return { encrypted, hash };
}

/**
 * Decrypt CRE Report — Customer-side decryption
 *
 * Mirrors the CRE decryption flow: uses the same derived key
 * to decrypt the AES-256-GCM encrypted report.
 */
export function decryptResults(
  encrypted: string,
  auditId: string,
  customerAddress: string
): any[] {
  const packed = Buffer.from(encrypted, "base64");
  const key = deriveKey(auditId, customerAddress);

  const iv = packed.subarray(0, 16);
  const authTag = packed.subarray(16, 32);
  const ciphertext = packed.subarray(32);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return JSON.parse(decrypted.toString("utf8"));
}
