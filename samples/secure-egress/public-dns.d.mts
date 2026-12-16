export type PublicAddress = {
  address: string;
  family: 4 | 6;
};

export type DNSResolver = (
  hostname: string,
  options: {
    all: true;
    verbatim: true;
  }
) => Promise<Array<{
  address: string;
  family: number;
}>>;

export function isPublicIPAddress(
  input: string
): boolean;

export function resolvePublicAddresses(
  hostname: string,
  resolver?: DNSResolver
): Promise<PublicAddress[]>;
