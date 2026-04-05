/**
 * Audithor CRE Workflow — Privacy-Preserving Audit Report Delivery
 *
 * This workflow uses Chainlink CRE with Confidential HTTP to encrypt
 * audit findings so that only the customer can decrypt them. API
 * credentials and report data are protected inside a Trusted Execution
 * Environment (TEE) — never exposed on-chain or in transit.
 *
 * Flow:
 * 1. HTTP trigger receives audit results from the Audithor backend
 * 2. ConfidentialHTTPClient encrypts findings with customer public key
 * 3. Returns encrypted report + integrity hash
 * 4. Hash can be verified on-chain via Hedera HCS
 *
 * Tracks:
 * - Best workflow with Chainlink CRE ($4,000)
 * - Best usage of Chainlink privacy standard ($2,000)
 */

import {
  Runner,
  handler,
  ConfidentialHTTPClient,
  ok,
  text,
} from "@chainlink/cre-sdk";
import { z } from "zod";

// Configuration schema for the workflow
const configSchema = z.object({
  encryptionEndpoint: z
    .string()
    .default("https://api.audithor.dev/v1/encrypt"),
});

type Config = z.infer<typeof configSchema>;

/**
 * CRE Workflow Handler
 *
 * Receives audit findings via HTTP trigger, encrypts them using
 * Confidential HTTP (TEE-protected), and returns the encrypted
 * report with an integrity hash for on-chain verification.
 */
const auditPrivacyHandler = handler(async (runtime) => {
  const confidentialClient = new ConfidentialHTTPClient();

  // Get audit results from the HTTP trigger payload
  const triggerData = runtime.getTriggerData();
  const auditResults = triggerData.payload;

  // Retrieve encryption key from CRE secrets (TEE-protected)
  const encryptionKey = runtime
    .getSecret({ id: "ENCRYPTION_KEY" })
    .result();

  // Use Confidential HTTP to encrypt the audit findings
  // The request is executed inside a TEE — credentials and data
  // are never exposed outside the enclave
  const encryptedResponse = await confidentialClient
    .sendRequest({
      url: "{{encryptionEndpoint}}/encrypt",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: {
          values: [{ secretIdentifier: "API_KEY" }],
        },
      },
      body: JSON.stringify({
        data: auditResults.findings,
        publicKey: auditResults.customerPublicKey,
        auditId: auditResults.auditId,
      }),
      templatePublicValues: {
        encryptionEndpoint: runtime.config.encryptionEndpoint,
      },
    })
    .result();

  if (!ok(encryptedResponse)) {
    throw new Error(
      `Confidential encryption failed: ${encryptedResponse.statusCode}`
    );
  }

  const encrypted = JSON.parse(text(encryptedResponse));

  // Return encrypted report metadata
  // Only the hash is safe to store on-chain — the ciphertext
  // can only be decrypted by the customer's private key
  return {
    encryptedReport: encrypted.ciphertext,
    reportHash: encrypted.hash,
    auditId: auditResults.auditId,
    customerAddress: auditResults.customerAddress,
    timestamp: Math.floor(Date.now() / 1000),
  };
});

// Export for CRE CLI simulation and deployment
export async function main() {
  const runner = await Runner.newRunner<Config>({ configSchema });
  await runner.run(auditPrivacyHandler);
}

main();
