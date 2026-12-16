export const HARNESS_NAME: string;
export const HARNESS_VERSION: string;
export const HARNESS_REPOSITORY: string;
export const PRODUCER_NAME: string;
export const HARNESS_DEFAULTS: Readonly<Record<string, string | number>>;
export const SCORERS: Readonly<
  Record<
    "deterministic" | "llm_judge" | "human",
    Readonly<{ idPrefix: string; name: string; version: string; requiresModel: boolean }>
  >
>;
