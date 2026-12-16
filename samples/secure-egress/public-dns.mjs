import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

const BLOCKED_IPV4_RANGES = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4',
  '240.0.0.0/4',
  '168.63.129.16/32'
].map(range => ipaddr.parseCIDR(range));

const GLOBAL_IPV6_RANGE =
  ipaddr.parseCIDR('2000::/3');

const BLOCKED_IPV6_RANGES = [
  '2001::/23',
  '2001:db8::/32',
  '2002::/16',
  '3fff::/20'
].map(range => ipaddr.parseCIDR(range));

const DNS_TIMEOUT_MS = 5000;
const MAX_DNS_ADDRESSES = 64;

export function isPublicIPAddress(input) {
  if (
    typeof input !== 'string' ||
    input.includes('%') ||
    !ipaddr.isValid(input)
  ) {
    return false;
  }

  let address;

  try {
    address = ipaddr.parse(input);
  } catch {
    return false;
  }

  if (address.kind() === 'ipv4') {
    return (
      address.range() === 'unicast' &&
      !BLOCKED_IPV4_RANGES.some(
        range => address.match(range)
      )
    );
  }

  if (address.isIPv4MappedAddress()) {
    return false;
  }

  return (
    address.range() === 'unicast' &&
    address.match(GLOBAL_IPV6_RANGE) &&
    !BLOCKED_IPV6_RANGES.some(
      range => address.match(range)
    )
  );
}

export async function resolvePublicAddresses(
  hostname,
  resolver = lookup
) {
  if (
    typeof hostname !== 'string' ||
    hostname.length === 0 ||
    hostname.length > 253 ||
    !hostname.includes('.') ||
    !/^[a-z0-9.-]+$/i.test(hostname) ||
    hostname.endsWith('.')
  ) {
    throw new Error('Invalid DNS hostname');
  }

  let timer;
  let records;

  try {
    records = await Promise.race([
      resolver(hostname, {
        all: true,
        verbatim: true
      }),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('DNS resolution timed out')),
          DNS_TIMEOUT_MS
        );
      })
    ]);
  } catch {
    throw new Error('Endpoint DNS resolution failed');
  } finally {
    clearTimeout(timer);
  }

  if (
    !Array.isArray(records) ||
    records.length === 0 ||
    records.length > MAX_DNS_ADDRESSES
  ) {
    throw new Error('Invalid DNS resolution result');
  }

  const addresses = [];
  const seen = new Set();

  for (const record of records) {
    if (
      !record ||
      typeof record.address !== 'string' ||
      ![4, 6].includes(record.family) ||
      !isPublicIPAddress(record.address)
    ) {
      throw new Error(
        'Endpoint resolves to a prohibited address'
      );
    }

    const parsed = ipaddr.parse(record.address);

    const expectedFamily =
      parsed.kind() === 'ipv4' ? 4 : 6;

    if (record.family !== expectedFamily) {
      throw new Error('Invalid DNS address family');
    }

    const normalized = parsed.toString();
    const key = `${record.family}:${normalized}`;

    if (!seen.has(key)) {
      seen.add(key);

      addresses.push({
        address: normalized,
        family: record.family
      });
    }
  }

  return addresses;
}
