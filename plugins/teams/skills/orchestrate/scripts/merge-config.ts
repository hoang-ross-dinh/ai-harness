#!/usr/bin/env -S node --experimental-strip-types
// merge-config.ts — Deep-merge two YAML config files. Local overrides base.
// Run: ./merge-config.ts <base.yaml> <local.yaml>
//
// Merge rules:
//   - Objects: recursive merge (local keys override matching base keys; unspecified preserved)
//   - Arrays: local replaces base entirely
//   - Scalars: local replaces base
//
// Output: merged YAML to stdout.

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

interface YamlModule {
  parse(input: string): unknown;
  stringify(value: unknown, options?: { lineWidth?: number }): string;
}

function requireYaml(): YamlModule {
  try {
    return require('yaml');
  } catch {
    const globalRoot = (execSync('npm root -g', { encoding: 'utf8' }) as string).trim();
    return require(path.join(globalRoot, 'yaml'));
  }
}

const YAML = requireYaml();

type PlainObject = Record<string, unknown>;

function isPlainObject(v: unknown): v is PlainObject {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(base: unknown, local: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(local)) {
    return local;
  }
  const merged: PlainObject = { ...base };
  for (const [key, val] of Object.entries(local)) {
    if (key in merged && isPlainObject(merged[key]) && isPlainObject(val)) {
      merged[key] = deepMerge(merged[key], val);
    } else {
      merged[key] = val;
    }
  }
  return merged;
}

const args = process.argv.slice(2);
if (args.length !== 2) {
  console.error(`Usage: node --experimental-strip-types ${process.argv[1]} <base.yaml> <local.yaml>`);
  process.exit(1);
}

const base = YAML.parse(fs.readFileSync(args[0], 'utf8') as string) || {};
const local = YAML.parse(fs.readFileSync(args[1], 'utf8') as string) || {};
const merged = deepMerge(base, local);

console.log(YAML.stringify(merged, { lineWidth: 0 }));
