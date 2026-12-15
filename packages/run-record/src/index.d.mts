export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonObject = { [key: string]: JsonValue };

export class CanonicalizationError extends Error {
  readonly path: string;
}

export function canonicalize(value: unknown): string;
export function canonicalBytes(value: unknown): Uint8Array;

export const HEX_DIGEST: RegExp;
export function sha256Hex(bytes: Uint8Array): Promise<string>;
export function digestJson(value: unknown): Promise<string>;
export function toHex(bytes: Uint8Array): string;
export function fromHex(hex: string): Uint8Array;

export type InclusionProof = {
  index: number;
  size: number;
  path: string[];
};

export function leafHash(leaf: unknown): Promise<Uint8Array>;
export function merkleRoot(leaves: unknown[]): Promise<string>;
export function inclusionProof(
  leaves: unknown[],
  index: number
): Promise<InclusionProof>;
export function verifyInclusion(
  leaf: unknown,
  proof: InclusionProof,
  expectedRoot: string
): Promise<boolean>;

export const RUN_RECORD_SPEC: "recensa.run-record/v1";
export const RUN_STATUSES: readonly RunStatus[];
export const RESULT_STATUSES: readonly ResultStatus[];

export type RunStatus = "completed" | "partial" | "failed" | "cancelled";
export type ResultStatus = "completed" | "error" | "cancelled";

export type ModelIdentity = {
  provider: string | null;
  name: string;
  revision: string | null;
  weights_digest: string | null;
};

export type ScorerIdentity = {
  id: string;
  type: string;
  name: string;
  version: string;
  model: ModelIdentity | null;
  config_digest: string;
};

export type RunConfiguration = {
  subject: {
    model: ModelIdentity;
    agent: {
      id: string | null;
      version: string | null;
      config_digest: string;
    };
  };
  harness: {
    name: string;
    version: string;
    source: { repository: string; commit: string } | null;
    settings_digest: string;
  };
  scorers: ScorerIdentity[];
  suite: {
    id: string | null;
    name: string;
    version: string;
    case_count: number;
    cases_root: string;
  };
};

export type CaseLeaf = {
  key: string;
  salt: string;
  scorer_id: string;
  case: JsonObject;
};

export type ResultScore = {
  scorer_id: string;
  metric: string;
  score: number;
  threshold: number | null;
  passed: boolean | null;
};

export type ResultLeaf = {
  case_key: string;
  attempt: number;
  status: ResultStatus;
  input: JsonValue[];
  output: JsonValue[];
  passed: boolean | null;
  scores: ResultScore[];
  error: string | null;
};

export type ResultSummary = {
  total_cases: number;
  completed: number;
  passed: number;
  failed: number;
  errored: number;
};

export type RunRecord = {
  spec: "recensa.run-record/v1";
  run_id: string;
  producer: { name: string; version: string };
  status: RunStatus;
  configuration: RunConfiguration;
  configuration_commitment: string;
  results: {
    count: number;
    root: string;
    summary: ResultSummary;
    reported_score: number | null;
  };
  started_at: string | null;
  completed_at: string | null;
};

export class RunRecordError extends Error {
  readonly path: string;
}

export function normalizeConfiguration(
  value: unknown,
  path?: string
): RunConfiguration;
export function normalizeCaseLeaf(value: unknown, path?: string): CaseLeaf;
export function normalizeResultLeaf(value: unknown, path?: string): ResultLeaf;
export function normalizeRunRecord(value: unknown, path?: string): RunRecord;

export function configurationCommitment(
  configuration: RunConfiguration
): Promise<string>;
export function casesRoot(leaves: CaseLeaf[]): Promise<string>;
export function resultsRoot(leaves: ResultLeaf[]): Promise<string>;
export function summarizeResults(
  leaves: ResultLeaf[],
  totalCases: number
): ResultSummary;
export function runDigest(record: RunRecord): Promise<string>;

export function buildRunRecord(options: {
  runId: string;
  producer: { name: string; version: string };
  status: RunStatus;
  configuration: RunConfiguration;
  results: ResultLeaf[];
  reportedScore?: number | null;
  startedAt?: string | Date | null;
  completedAt?: string | Date | null;
}): Promise<{ record: RunRecord; digest: string }>;

export const ANCHOR_CHAINS: readonly ["kaspa"];
export const KASPA_NETWORKS: readonly KaspaNetwork[];
export const DEFAULT_KASPA_APIS: Readonly<Record<KaspaNetwork, string>>;

export type KaspaNetwork = "mainnet" | "testnet-10";

export type RunAnchor = {
  chain: "kaspa";
  network: KaspaNetwork;
  transaction_id: string;
};

export type ResolvedAnchor =
  | { found: false }
  | {
      found: true;
      payload: string | null;
      accepted: boolean;
      accepting_block_hash: string | null;
      block_time: string | null;
    };

export type AnchorResolver = (anchor: RunAnchor) => Promise<ResolvedAnchor>;

export function encodeAnchorPayload(digest: string): string;
export function decodeAnchorPayload(payloadHex: string | null): string | null;
export function kaspaResolver(options?: {
  apis?: Partial<Record<KaspaNetwork, string>>;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): AnchorResolver;

export const RUN_BUNDLE_SPEC: "recensa.run-bundle/v1";

export type LeafDisclosure<T> = {
  leaves: T[];
  proofs?: InclusionProof[];
};

export type RunBundle = {
  spec: "recensa.run-bundle/v1";
  run_digest: string;
  record: RunRecord;
  anchors: RunAnchor[];
  disclosures: {
    agent_config?: JsonValue;
    harness_settings?: JsonValue;
    scorer_configs?: Record<string, JsonValue>;
    cases?: LeafDisclosure<CaseLeaf>;
    results?: LeafDisclosure<ResultLeaf>;
  };
};

export type Disclosure = "all" | "none" | string[];

export function buildRunBundle(options: {
  record: RunRecord;
  anchors?: RunAnchor[];
  agentConfig?: JsonValue;
  harnessSettings?: JsonValue;
  scorerConfigs?: Record<string, JsonValue>;
  cases?: CaseLeaf[];
  results?: ResultLeaf[];
  discloseCases?: Disclosure;
  discloseResults?: Disclosure;
}): Promise<RunBundle>;

export type VerificationCheck = {
  name: string;
  status: "pass" | "fail" | "skip" | "error";
  detail: string;
};

export type VerificationReport = {
  verdict: "verified" | "unanchored" | "failed";
  run_digest: string | null;
  checks: VerificationCheck[];
};

export function verifyRunBundle(
  bundle: unknown,
  options?: { resolveAnchor?: AnchorResolver | null }
): Promise<VerificationReport>;
