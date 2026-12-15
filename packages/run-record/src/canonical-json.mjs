// RFC 8785 JSON Canonicalization Scheme (JCS).
//
// Strings and numbers use ECMAScript JSON serialization, which is
// what RFC 8785 specifies. Object members are sorted by their keys'
// UTF-16 code units, which is JavaScript's default string ordering.
// Values JSON cannot represent exactly are rejected rather than
// silently dropped, so two parties can never hash different bytes
// for what they believe is the same record.

export class CanonicalizationError extends Error {
  constructor(path, message) {
    super(`${path || '$'}: ${message}`);
    this.name = 'CanonicalizationError';
    this.path = path || '$';
  }
}

const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function serializeString(value, path) {
  if (LONE_SURROGATE.test(value)) {
    throw new CanonicalizationError(path, 'string contains a lone surrogate');
  }

  return JSON.stringify(value);
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function serialize(value, path, seen) {
  if (value === null) {
    return 'null';
  }

  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';

    case 'string':
      return serializeString(value, path);

    case 'number':
      if (!Number.isFinite(value)) {
        throw new CanonicalizationError(path, 'number is not finite');
      }

      return JSON.stringify(value);

    case 'object':
      break;

    default:
      throw new CanonicalizationError(
        path,
        `unsupported value of type ${typeof value}`
      );
  }

  if (seen.has(value)) {
    throw new CanonicalizationError(path, 'circular reference');
  }

  seen.add(value);

  try {
    if (Array.isArray(value)) {
      const items = [];

      for (let index = 0; index < value.length; index++) {
        if (!(index in value)) {
          throw new CanonicalizationError(
            `${path}[${index}]`,
            'sparse arrays are not allowed'
          );
        }

        items.push(serialize(value[index], `${path}[${index}]`, seen));
      }

      return `[${items.join(',')}]`;
    }

    if (!isPlainObject(value)) {
      throw new CanonicalizationError(
        path,
        'only plain objects, arrays, strings, finite numbers, booleans and null are allowed'
      );
    }

    const keys = Object.keys(value).sort();
    const members = [];

    for (const key of keys) {
      const memberPath = `${path}.${key}`;

      if (value[key] === undefined) {
        throw new CanonicalizationError(memberPath, 'value is undefined');
      }

      members.push(
        `${serializeString(key, memberPath)}:${serialize(value[key], memberPath, seen)}`
      );
    }

    return `{${members.join(',')}}`;
  } finally {
    seen.delete(value);
  }
}

export function canonicalize(value) {
  return serialize(value, '$', new Set());
}

export function canonicalBytes(value) {
  return new TextEncoder().encode(canonicalize(value));
}
