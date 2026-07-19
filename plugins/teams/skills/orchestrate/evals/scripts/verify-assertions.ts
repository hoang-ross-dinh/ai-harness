#!/usr/bin/env node --experimental-strip-types
/**
 * Verifies eval assertions against extracted tool call data (JSONL).
 * Output: JSON to stdout matching grading.json expectations[] schema.
 */

import * as fs from "fs";

const USAGE = `Usage: verify-assertions.ts <tool-calls.jsonl> <eval-metadata.json>
       verify-assertions.ts --help

Verifies eval assertions against extracted tool call data.
Output: JSON to stdout matching grading.json expectations[] schema.`;

// Known tool names for detection
const KNOWN_TOOLS = new Set([
  "Agent", "SendMessage", "Bash", "Read", "Edit", "Write", "Glob", "Grep",
  "WebFetch", "WebSearch", "TeamCreate", "TeamDelete", "TaskCreate", "TaskGet",
  "TaskList", "TaskUpdate", "TaskStop", "NotebookEdit", "Artifact", "Skill",
  "Monitor", "CronCreate", "CronDelete", "CronList", "EnterWorktree",
  "ExitWorktree", "ToolSearch", "AskUserQuestion", "ReportFindings",
]);

type ToolCallRecord = {
  type: "tool_call";
  tool: string;
  params: Record<string, unknown>;
  index: number;
};

type TextOutputRecord = {
  type: "text_output";
  content: string;
  index: number;
};

type OutputRecord = ToolCallRecord | TextOutputRecord;

type Assertion = {
  name: string;
  type: string;
  description: string;
  check: string;
};

type EvalMetadata = {
  eval_id: number;
  eval_name: string;
  prompt: string;
  assertions: Assertion[];
};

type Expectation = {
  text: string;
  passed: boolean | null;
  evidence: string;
};

type GradingOutput = {
  expectations: Expectation[];
  summary: {
    passed: number;
    failed: number;
    total: number;
    pass_rate: number;
  };
};

// --- Parsing helpers ---

function resolveToolName(name: string): string | null {
  if (KNOWN_TOOLS.has(name)) return name;
  const lower = name.toLowerCase();
  for (const t of KNOWN_TOOLS) {
    if (t.toLowerCase() === lower) return t;
  }
  return null;
}

function extractToolNames(check: string): string[] {
  const found: string[] = [];
  // Match capitalized words that are known tools (case-insensitive lookup)
  const words = check.match(/\b[A-Za-z][a-zA-Z]+\b/g) ?? [];
  for (const w of words) {
    const resolved = resolveToolName(w);
    if (resolved) found.push(resolved);
  }
  return [...new Set(found)];
}

type ParamCondition = { key: string; value: string };

function extractParamConditions(check: string): ParamCondition[] {
  const conditions: ParamCondition[] = [];
  // Match key='value', key="value", or key=unquoted_value
  const re = /(\w+)\s*=\s*(?:['"]([^'"]+)['"]|(\S+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(check)) !== null) {
    conditions.push({ key: m[1], value: m[2] ?? m[3] });
  }
  return conditions;
}

function extractContainingStrings(check: string): string[] {
  const results: string[] = [];
  // Match 'text' or "text" after "containing" / "contain" / "with"
  // Also match standalone quoted strings in the check
  const re = /['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(check)) !== null) {
    results.push(m[1]);
  }
  return results;
}

function extractPathPatterns(check: string): { include: string[]; exclude: string[] } {
  const include: string[] = [];
  const exclude: string[] = [];

  // Only match absolute paths (starting with /) with at least 2 segments for includes
  const absPathRe = /(\/[\w.\-*]+(?:\/[\w.\-*]*){1,})/g;
  let m: RegExpExecArray | null;
  while ((m = absPathRe.exec(check)) !== null) {
    const candidate = m[1];
    // Skip single-segment "paths" like /Write — must have at least one real directory component
    if ((candidate.match(/\//g) ?? []).length < 2) continue;
    include.push(candidate);
  }

  // Look for exclusions: "excluding X and Y" — match relative paths/dirs too (e.g. .planning/)
  const excludeRe = /(?:excluding|except)\s+((?:['"]?\.?[\w./\-*]+['"]?\s+(?:and\s+)?)+)/gi;
  while ((m = excludeRe.exec(check)) !== null) {
    // Split on "and" and commas
    const parts = m[1].split(/\s+and\s+|,\s*/i);
    for (const part of parts) {
      const cleaned = part.replace(/['"]/g, "").trim();
      if (cleaned) {
        exclude.push(cleaned);
        // Remove from include if it snuck in
        const idx = include.indexOf(cleaned);
        if (idx !== -1) include.splice(idx, 1);
      }
    }
  }

  return { include, exclude };
}

function extractOrdering(check: string): { before: string[]; after: string[] } | null {
  // "A before B" or "B after A" — tolerate filler words (e.g. "before the first Agent")
  // Strategy: split on "before"/"after", resolve the last known tool on each side
  const beforeIdx = check.search(/\bbefore\b/i);
  if (beforeIdx >= 0) {
    const leftPart = check.slice(0, beforeIdx);
    const rightPart = check.slice(beforeIdx + "before".length);
    const leftTools = extractToolNames(leftPart);
    const rightTools = extractToolNames(rightPart);
    if (leftTools.length > 0 && rightTools.length > 0) {
      return { before: [leftTools[leftTools.length - 1]], after: [rightTools[0]] };
    }
  }

  const afterIdx = check.search(/\bafter\b/i);
  if (afterIdx >= 0) {
    const leftPart = check.slice(0, afterIdx);
    const rightPart = check.slice(afterIdx + "after".length);
    const leftTools = extractToolNames(leftPart);
    const rightTools = extractToolNames(rightPart);
    if (leftTools.length > 0 && rightTools.length > 0) {
      return { after: [leftTools[leftTools.length - 1]], before: [rightTools[0]] };
    }
  }

  return null;
}

function hasOrLogic(check: string): boolean {
  // Strip quoted strings before checking — "or" inside quotes is content, not logic
  const stripped = check.replace(/['"][^'"]*['"]/g, "");
  return /\bor\b/i.test(stripped);
}

// --- Matchers ---

function paramsMatch(params: Record<string, unknown>, conditions: ParamCondition[]): boolean {
  for (const { key, value } of conditions) {
    const pval = params[key];
    if (typeof pval !== "string" || pval !== value) return false;
  }
  return true;
}

function isRegexPattern(s: string): boolean {
  return /[.*+?\[\]\\^${}()|]/.test(s) && s.length > 1;
}

function textMatchesTarget(text: string, target: string): boolean {
  if (isRegexPattern(target)) {
    try {
      return new RegExp(target, "i").test(text);
    } catch {
      return text.toLowerCase().includes(target.toLowerCase());
    }
  }
  return text.toLowerCase().includes(target.toLowerCase());
}

function stringValuesContain(params: Record<string, unknown>, targets: string[]): boolean {
  const allText = JSON.stringify(params);
  return targets.every(t => textMatchesTarget(allText, t));
}

function pathMatchesFilter(
  pathStr: string,
  includes: string[],
  excludes: string[]
): boolean {
  if (includes.length === 0) return false;
  const lower = pathStr.toLowerCase();
  const matchesInclude = includes.some(p => lower.includes(p.toLowerCase()));
  if (!matchesInclude) return false;
  const matchesExclude = excludes.some(p => lower.includes(p.toLowerCase()));
  return !matchesExclude;
}

// --- Assertion verifiers ---

function verifyToolCallPresent(
  records: OutputRecord[],
  assertion: Assertion
): Expectation {
  const { check, name, description } = assertion;
  const toolCalls = records.filter(r => r.type === "tool_call") as ToolCallRecord[];

  const toolNames = extractToolNames(check);
  const paramConditions = extractParamConditions(check);
  const ordering = extractOrdering(check);
  const paramValues = new Set(paramConditions.map(c => c.value));
  const containingStrings = extractContainingStrings(check).filter(
    s => !paramValues.has(s)
  );

  if (toolNames.length === 0 && !ordering) {
    return {
      text: `${name}: ${description}`,
      passed: null,
      evidence: "Could not parse check string — manual review needed",
    };
  }

  // Ordering assertion: A before B
  if (ordering) {
    const { before: beforeTools, after: afterTools } = ordering;
    const beforeCalls = toolCalls.filter(tc => beforeTools.includes(tc.tool));
    const afterCalls = toolCalls.filter(tc => afterTools.includes(tc.tool));

    if (beforeCalls.length === 0) {
      return {
        text: `${name}: ${description}`,
        passed: false,
        evidence: `No ${beforeTools.join("/")} tool call found. Cannot verify ordering.`,
      };
    }
    if (afterCalls.length === 0) {
      return {
        text: `${name}: ${description}`,
        passed: false,
        evidence: `No ${afterTools.join("/")} tool call found. Cannot verify ordering.`,
      };
    }

    const minBefore = Math.min(...beforeCalls.map(tc => tc.index));
    const minAfter = Math.min(...afterCalls.map(tc => tc.index));
    const passed = minBefore < minAfter;

    return {
      text: `${name}: ${description}`,
      passed,
      evidence: passed
        ? `${beforeTools[0]} at index ${minBefore} appears before ${afterTools[0]} at index ${minAfter}.`
        : `${beforeTools[0]} at index ${minBefore} does NOT appear before ${afterTools[0]} at index ${minAfter}.`,
    };
  }

  // Standard presence check
  const matched = toolCalls.filter(tc => {
    if (toolNames.length > 0 && !toolNames.includes(tc.tool)) return false;
    if (!paramsMatch(tc.params, paramConditions)) return false;
    if (containingStrings.length > 0) {
      if (hasOrLogic(check)) {
        const paramText = JSON.stringify(tc.params);
        if (!containingStrings.some(s => textMatchesTarget(paramText, s))) return false;
      } else {
        if (!stringValuesContain(tc.params, containingStrings)) return false;
      }
    }
    return true;
  });

  const passed = matched.length > 0;
  const toolDesc = toolNames.length > 0 ? toolNames.join("/") : "matching";

  return {
    text: `${name}: ${description}`,
    passed,
    evidence: passed
      ? `Found ${matched.length} matching ${toolDesc} tool call(s) at index/indices: ${matched.map(m => m.index).join(", ")}.`
      : `No matching ${toolDesc} tool call found. Total tool calls scanned: ${toolCalls.length}.`,
  };
}

function verifyToolCallAbsent(
  records: OutputRecord[],
  assertion: Assertion
): Expectation {
  const { check, name, description } = assertion;
  const toolCalls = records.filter(r => r.type === "tool_call") as ToolCallRecord[];

  const toolNames = extractToolNames(check);
  const paramConditions = extractParamConditions(check);
  const { include: pathIncludes, exclude: pathExcludes } = extractPathPatterns(check);
  const containingStrings = extractContainingStrings(check).filter(
    s => !paramConditions.some(c => c.value === s) && !pathIncludes.includes(s) && !pathExcludes.includes(s)
  );

  if (toolNames.length === 0 && pathIncludes.length === 0) {
    return {
      text: `${name}: ${description}`,
      passed: null,
      evidence: "Could not parse check string — manual review needed",
    };
  }

  const matched = toolCalls.filter(tc => {
    // Must match tool name if specified
    if (toolNames.length > 0 && !toolNames.includes(tc.tool)) return false;

    // If path filters are present, check file_path or path params
    if (pathIncludes.length > 0) {
      const pathParam =
        (tc.params["file_path"] as string | undefined) ??
        (tc.params["path"] as string | undefined) ??
        "";
      if (!pathMatchesFilter(pathParam, pathIncludes, pathExcludes)) return false;
    }

    if (!paramsMatch(tc.params, paramConditions)) return false;

    if (containingStrings.length > 0) {
      if (!stringValuesContain(tc.params, containingStrings)) return false;
    }

    return true;
  });

  const passed = matched.length === 0;
  const toolDesc = toolNames.length > 0 ? toolNames.join("/") : "matching";

  return {
    text: `${name}: ${description}`,
    passed,
    evidence: passed
      ? `No ${toolDesc} tool calls found matching the constraint. Total tool calls scanned: ${toolCalls.length}.`
      : `Found ${matched.length} forbidden ${toolDesc} tool call(s) at index/indices: ${matched.map(m => m.index).join(", ")}.`,
  };
}

function verifyOutputContains(
  records: OutputRecord[],
  assertion: Assertion
): Expectation {
  const { check, name, description } = assertion;
  const textRecords = records.filter(r => r.type === "text_output") as TextOutputRecord[];
  const allText = textRecords.map(r => r.content).join("\n");

  const targets = extractContainingStrings(check);
  if (targets.length === 0) {
    return {
      text: `${name}: ${description}`,
      passed: null,
      evidence: "Could not parse check string — manual review needed",
    };
  }

  let passed: boolean;
  if (hasOrLogic(check)) {
    passed = targets.some(t => textMatchesTarget(allText, t));
  } else {
    passed = targets.every(t => textMatchesTarget(allText, t));
  }

  const logic = hasOrLogic(check) ? "OR" : "AND";
  const missing = targets.filter(t => !textMatchesTarget(allText, t));

  return {
    text: `${name}: ${description}`,
    passed,
    evidence: passed
      ? `All required strings found in text output (${logic} logic). Targets: ${targets.map(t => `'${t}'`).join(", ")}.`
      : `Missing required strings in text output: ${missing.map(t => `'${t}'`).join(", ")}. Total text records: ${textRecords.length}.`,
  };
}

function verifyToolCallOrder(
  records: OutputRecord[],
  assertion: Assertion
): Expectation {
  const { check, name, description } = assertion;
  const toolCalls = records.filter(r => r.type === "tool_call") as ToolCallRecord[];

  const ordering = extractOrdering(check);
  if (!ordering) {
    return {
      text: `${name}: ${description}`,
      passed: null,
      evidence: "Could not parse ordering from check string — manual review needed",
    };
  }

  const { before: beforeTools, after: afterTools } = ordering;
  const beforeCalls = toolCalls.filter(tc => beforeTools.includes(tc.tool));
  const afterCalls = toolCalls.filter(tc => afterTools.includes(tc.tool));

  if (beforeCalls.length === 0 || afterCalls.length === 0) {
    return {
      text: `${name}: ${description}`,
      passed: false,
      evidence: `Could not find both tools for ordering check. ${beforeTools[0]}: ${beforeCalls.length} calls, ${afterTools[0]}: ${afterCalls.length} calls.`,
    };
  }

  const minBefore = Math.min(...beforeCalls.map(tc => tc.index));
  const minAfter = Math.min(...afterCalls.map(tc => tc.index));
  const passed = minBefore < minAfter;

  return {
    text: `${name}: ${description}`,
    passed,
    evidence: passed
      ? `${beforeTools[0]} (index ${minBefore}) correctly appears before ${afterTools[0]} (index ${minAfter}).`
      : `${beforeTools[0]} (index ${minBefore}) does NOT appear before ${afterTools[0]} (index ${minAfter}).`,
  };
}

function verifyAssertion(records: OutputRecord[], assertion: Assertion): Expectation {
  switch (assertion.type) {
    case "tool_call_present":
      return verifyToolCallPresent(records, assertion);
    case "tool_call_absent":
      return verifyToolCallAbsent(records, assertion);
    case "output_contains":
      return verifyOutputContains(records, assertion);
    case "tool_call_order":
      return verifyToolCallOrder(records, assertion);
    default:
      return {
        text: `${assertion.name}: ${assertion.description}`,
        passed: null,
        evidence: `Unknown assertion type '${assertion.type}' — manual review needed`,
      };
  }
}

// --- Main ---

function loadJsonl(filePath: string): OutputRecord[] {
  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split("\n");
  const records: OutputRecord[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line) as OutputRecord;
      records.push(parsed);
    } catch {
      process.stderr.write(`Warning: skipping invalid JSONL on line ${i + 1}\n`);
    }
  }

  return records;
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(USAGE + "\n");
    process.exit(0);
  }

  if (args.length < 2) {
    process.stderr.write("Error: expected two arguments: <tool-calls.jsonl> <eval-metadata.json>\n");
    process.exit(1);
  }

  const [jsonlPath, metaPath] = args;

  if (!fs.existsSync(jsonlPath)) {
    process.stderr.write(`Error: file not found: ${jsonlPath}\n`);
    process.exit(1);
  }

  if (!fs.existsSync(metaPath)) {
    process.stderr.write(`Error: file not found: ${metaPath}\n`);
    process.exit(1);
  }

  let evalMeta: EvalMetadata;
  try {
    evalMeta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as EvalMetadata;
  } catch {
    process.stderr.write(`Error: could not parse eval metadata JSON: ${metaPath}\n`);
    process.exit(1);
  }

  const assertions = evalMeta.assertions ?? [];

  if (assertions.length === 0) {
    const output: GradingOutput = {
      expectations: [],
      summary: { passed: 0, failed: 0, total: 0, pass_rate: 0 },
    };
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
    return;
  }

  const records = loadJsonl(jsonlPath);
  const expectations: Expectation[] = assertions.map(a => verifyAssertion(records, a));

  const passedCount = expectations.filter(e => e.passed === true).length;
  const failedCount = expectations.filter(e => e.passed === false).length;
  const total = expectations.length;

  const output: GradingOutput = {
    expectations,
    summary: {
      passed: passedCount,
      failed: failedCount,
      total,
      pass_rate: total > 0 ? Math.round((passedCount / total) * 100) / 100 : 0,
    },
  };

  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}

main();
