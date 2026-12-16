export type ValidatedEndpoint = {
  url: string;
  hostname: string;
  port: 443;
};

export function validateEndpoint(
  input: string
): ValidatedEndpoint;
