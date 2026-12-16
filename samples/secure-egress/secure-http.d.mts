import type {
  ConnectionCredentials
} from "./credential-crypto.mjs";

export type SecureRequestOptions = {
  endpoint: string;
  body: unknown;
  credentials?: ConnectionCredentials | null;
  timeoutMs?: number;
};

export type SecureResponse = {
  statusCode: number;
  data: unknown;
  latencyMs: number;
  responseBytes: number;
};

export function secureJsonRequest(
  options: SecureRequestOptions
): Promise<SecureResponse>;
