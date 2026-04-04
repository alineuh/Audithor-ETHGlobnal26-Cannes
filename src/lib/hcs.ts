import {
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  TopicId,
} from "@hashgraph/sdk";
import { getHederaClient } from "./hedera";

export type AuditEventType = "AUDIT_START" | "FINDING" | "PAYMENT" | "AUDIT_COMPLETE";

export interface AuditEvent {
  type: AuditEventType;
  auditId: string;
  timestamp: number;
  data: Record<string, unknown>;
}

export async function createAuditTopic(): Promise<string> {
  const client = getHederaClient();
  const tx = await new TopicCreateTransaction()
    .setTopicMemo("AudiThor Audit Log")
    .execute(client);
  const receipt = await tx.getReceipt(client);
  return receipt.topicId!.toString();
}

export async function logAuditEvent(
  topicId: string,
  event: AuditEvent
): Promise<{ sequenceNumber: number; transactionId: string }> {
  const client = getHederaClient();
  const tx = await new TopicMessageSubmitTransaction()
    .setTopicId(TopicId.fromString(topicId))
    .setMessage(JSON.stringify(event))
    .execute(client);
  const receipt = await tx.getReceipt(client);
  return {
    sequenceNumber: Number(receipt.topicSequenceNumber),
    transactionId: tx.transactionId.toString(),
  };
}
