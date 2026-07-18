#!/usr/bin/env node --experimental-strip-types
/**
 * Extracts tool calls and text output from a Claude Code agent transcript (JSONL).
 * Output: JSONL to stdout — one record per tool call or text block, with a monotonic index.
 */

import * as fs from "fs";

const USAGE = `Usage: extract-tool-calls.ts <transcript-file>
       extract-tool-calls.ts --help

Extracts tool calls and text output from a Claude Code agent transcript.
Output: JSONL to stdout (one JSON object per line)`;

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

function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(USAGE + "\n");
    process.exit(0);
  }

  const filePath = args[0];

  if (!fs.existsSync(filePath)) {
    process.stderr.write(`Error: file not found: ${filePath}\n`);
    process.exit(1);
  }

  let raw: string;
  try {
    raw = fs.readFileSync(filePath, "utf-8");
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error reading file: ${msg}\n`);
    process.exit(1);
  }
  const lines = raw.split("\n");

  let index = 0;
  const records: OutputRecord[] = [];

  for (let lineNum = 0; lineNum < lines.length; lineNum++) {
    const line = lines[lineNum].trim();
    if (!line) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      process.stderr.write(
        `Warning: skipping invalid JSON on line ${lineNum + 1}\n`
      );
      continue;
    }

    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;

    // Pre-normalized format: {"tool": "...", "params": {...}}
    if (typeof obj["tool"] === "string" && obj["params"] !== undefined) {
      records.push({
        type: "tool_call",
        tool: obj["tool"] as string,
        params: (obj["params"] as Record<string, unknown>) ?? {},
        index: index++,
      });
      continue;
    }

    // Claude Code transcript format: {"type": "assistant", "message": {"content": [...]}}
    if (obj["type"] === "assistant") {
      const message = obj["message"] as Record<string, unknown> | undefined;
      if (!message) continue;

      const content = message["content"];
      if (!Array.isArray(content)) continue;

      const textParts: string[] = [];

      for (const block of content) {
        if (typeof block !== "object" || block === null) continue;
        const b = block as Record<string, unknown>;

        if (b["type"] === "tool_use") {
          // Flush accumulated text before this tool call
          if (textParts.length > 0) {
            records.push({
              type: "text_output",
              content: textParts.join(""),
              index: index++,
            });
            textParts.length = 0;
          }
          records.push({
            type: "tool_call",
            tool: (b["name"] as string) ?? "unknown",
            params: (b["input"] as Record<string, unknown>) ?? {},
            index: index++,
          });
        } else if (b["type"] === "text" && typeof b["text"] === "string") {
          textParts.push(b["text"]);
        }
      }

      // Flush remaining text
      if (textParts.length > 0) {
        records.push({
          type: "text_output",
          content: textParts.join(""),
          index: index++,
        });
      }
    }
  }

  for (const record of records) {
    process.stdout.write(JSON.stringify(record) + "\n");
  }
}

main();
