import { isIP } from 'node:net';

const MAX_URL_LENGTH = 2048;

const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.intranet',
  '.lan',
  '.home',
  '.corp',
  '.private',
  '.test',
  '.invalid',
  '.example',
  '.onion',
  '.arpa',
  '.alt'
];

const BLOCKED_HOSTS = new Set([
  'localhost',
  'metadata',
  'instance-data',
  'metadata.google.internal',
  'metadata.google.com',
  'kubernetes.default.svc',
  'host.docker.internal',
  'gateway.docker.internal'
]);

export function validateEndpoint(input) {
  if (
    typeof input !== 'string' ||
    input.length === 0 ||
    input.length > MAX_URL_LENGTH ||
    input !== input.trim() ||
    /[\x00-\x20\x7f\\]/.test(input) ||
    !input.startsWith('https://') ||
    input.includes('?') ||
    input.includes('#')
  ) {
    throw new Error('Invalid HTTPS endpoint');
  }

  const authority = input
    .slice('https://'.length)
    .split('/')[0];

  if (
    !authority ||
    authority.includes('@') ||
    authority.includes('%')
  ) {
    throw new Error('Invalid endpoint authority');
  }

  let url;

  try {
    url = new URL(input);
  } catch {
    throw new Error('Invalid endpoint URL');
  }

  if (url.protocol !== 'https:') {
    throw new Error('HTTPS is required');
  }

  if (url.username || url.password) {
    throw new Error(
      'Embedded URL credentials are not allowed'
    );
  }

  if (url.port && url.port !== '443') {
    throw new Error(
      'Only standard HTTPS port 443 is supported'
    );
  }

  if (url.search || url.hash) {
    throw new Error(
      'Query parameters and fragments are not supported'
    );
  }

  const hostname = url.hostname.toLowerCase();

  if (
    hostname.startsWith('[') ||
    isIP(hostname) !== 0
  ) {
    throw new Error(
      'Direct IP endpoints are not supported'
    );
  }

  if (
    hostname.length > 253 ||
    hostname.endsWith('.') ||
    !hostname.includes('.')
  ) {
    throw new Error(
      'A public DNS hostname is required'
    );
  }

  if (
    BLOCKED_HOSTS.has(hostname) ||
    BLOCKED_SUFFIXES.some(
      suffix => hostname.endsWith(suffix)
    )
  ) {
    throw new Error(
      'Internal endpoints are not allowed'
    );
  }

  const labels = hostname.split('.');

  for (const label of labels) {
    if (
      label.length === 0 ||
      label.length > 63 ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
    ) {
      throw new Error('Invalid DNS hostname');
    }
  }

  if (
    !/^[a-z]/.test(labels[labels.length - 1])
  ) {
    throw new Error('Invalid DNS suffix');
  }

  const normalized = url.toString();

  if (normalized.length > MAX_URL_LENGTH) {
    throw new Error('Endpoint URL is too long');
  }

  return {
    url: normalized,
    hostname,
    port: 443
  };
}
