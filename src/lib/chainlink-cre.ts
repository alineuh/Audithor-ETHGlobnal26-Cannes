export interface AuditResultsPayload {
  auditId: string;
  findings: any[];
  customerPublicKey: string;
  customerAddress: string;
}

export async function triggerCREWorkflow(payload: AuditResultsPayload): Promise<{
  encrypted: string;
  hash: string;
}> {
  // In production, this would trigger the actual CRE workflow via HTTP
  // For hackathon demo, we simulate the encryption
  const reportJson = JSON.stringify(payload.findings);
  const encrypted = Buffer.from(reportJson).toString("base64");
  const hash = "0x" + Buffer.from(encrypted).toString("hex").slice(0, 64);

  return { encrypted, hash };
}

export function decryptResults(encrypted: string): any[] {
  const json = Buffer.from(encrypted, "base64").toString();
  return JSON.parse(json);
}
