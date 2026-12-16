import type {
  CaseLeaf,
  Disclosure,
  RunBundle,
  RunConfiguration,
  RunRecord,
  RunStatus
} from "../../packages/run-record/src/index.mjs";

type Json = unknown;

export class RunSnapshotError extends Error {
  readonly code: string;
  constructor(code: string, message: string);
}

export type SnapshotTestCase = {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  input_messages: Json[];
  expected_behavior?: string | null;
  reference_answer?: string | null;
  scoring_configuration: Record<string, Json>;
  scorer: "deterministic" | "llm_judge" | "human";
  pass_threshold: number | string;
  weight: number | string;
  position: number;
  enabled?: boolean;
};

export type PreparedRunSnapshot = {
  record_spec: "recensa.run-record/v1";
  configuration_snapshot: RunConfiguration;
  suite_snapshot: { cases: CaseLeaf[] };
  provenance_disclosures: {
    agent_config: Json;
    harness_settings: Json;
    scorer_configs: Record<string, Json>;
  };
  harness_version: string;
  configuration_hash: string;
  total_cases: number;
};

export function scorerForCase(testCase: SnapshotTestCase): {
  id: string;
  type: string;
  name: string;
  version: string;
  model: RunConfiguration["subject"]["model"] | null;
  settings: Json;
};

export function prepareRunSnapshot(
  input: {
    agent: { id: string; provider?: string | null; model?: string | null };
    agentVersion: {
      id: string;
      version_number: number;
      model?: string | null;
      configuration?: Json;
    };
    connection: {
      endpoint_url: string;
      connection_type: string;
      auth_type: string;
      request_template?: Json;
      response_mapping?: Json;
      timeout_ms: number;
    };
    suite: { id: string; name: string; version: number | string };
    testCases: SnapshotTestCase[];
    sourceCommit?: string | null;
  },
  dependencies?: { salt?: () => string }
): Promise<PreparedRunSnapshot>;

export type SealableRun = {
  id: string;
  organization_id: string;
  record_spec: string | null;
  status: RunStatus | string;
  configuration_snapshot: Json;
  configuration_hash: string;
  harness_version: string;
  overall_score: number | string | null;
  started_at: string | null;
  completed_at: string | null;
};

export type SealableResult = {
  case_key: string;
  attempt_number: number;
  status: string;
  input_messages: Json[];
  output_messages: Json[];
  passed: boolean | null;
  error_message: string | null;
  scores: {
    metric: string;
    scorer: string;
    scorer_version: string;
    score: number | string;
    threshold: number | string | null;
    passed: boolean | null;
    scoring_metadata: { scorer_id?: string } & Record<string, Json>;
  }[];
};

export function sealRunRecord(input: {
  run: SealableRun;
  results: SealableResult[];
}): Promise<{
  record: RunRecord;
  digest: string;
  evidence: {
    organization_id: string;
    run_id: string;
    evidence_type: "run_record";
    schema_version: "recensa.run-record/v1";
    hash_algorithm: "sha256";
    content_hash: string;
    merkle_root: string;
    manifest: RunRecord;
    record_count: number;
  };
}>;

export function exportRunBundle(input: {
  run: SealableRun & {
    suite_snapshot: { cases: CaseLeaf[] };
    provenance_disclosures: PreparedRunSnapshot["provenance_disclosures"];
  };
  evidence: {
    run_id: string;
    evidence_type: string;
    content_hash: string;
    manifest: RunRecord;
  };
  results: SealableResult[];
  anchors?: {
    status: string;
    network: "mainnet" | "testnet-10";
    transaction_id: string | null;
    commitment_hash: string;
  }[];
  discloseCases?: Disclosure;
  discloseResults?: Disclosure;
  discloseConfiguration?: boolean;
}): Promise<RunBundle>;
