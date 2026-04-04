import {
  Runner,
  handler,
  HTTPClient,
  ConfidentialHTTPClient,
  ok,
  text,
} from "@chainlink/cre-sdk";
import { z } from "zod";

const configSchema = z.object({
  encryptionEndpoint: z.string().default("https://api.audithor.dev/encrypt"),
});

type Config = z.infer<typeof configSchema>;

handler(async (runtime) => {
  const confidentialClient = new ConfidentialHTTPClient();
  const triggerData = runtime.getTriggerData();
  const auditResults = triggerData.payload;
  const encryptionKey = runtime.getSecret({ id: "ENCRYPTION_KEY" }).result();

  const encryptedResponse = await confidentialClient
    .sendRequest({
      url: "{{encryptionEndpoint}}/encrypt",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: { values: [{ secretIdentifier: "API_KEY" }] },
      },
      body: JSON.stringify({
        data: auditResults.findings,
        publicKey: auditResults.customerPublicKey,
      }),
      templatePublicValues: {
        encryptionEndpoint: runtime.config.encryptionEndpoint,
      },
    })
    .result();

  if (!ok(encryptedResponse)) {
    throw new Error(`Encryption failed: ${encryptedResponse.statusCode}`);
  }

  const encrypted = JSON.parse(text(encryptedResponse));
  return {
    encryptedReport: encrypted.ciphertext,
    reportHash: encrypted.hash,
    auditId: auditResults.auditId,
    customerAddress: auditResults.customerAddress,
    timestamp: Math.floor(Date.now() / 1000),
  };
});

export async function main() {
  const runner = await Runner.newRunner<Config>({ configSchema });
  await runner.run(handler);
}

main();
