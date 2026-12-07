import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const writesPullRequestBody =
  /(^|[\s;&|(])gh\s+pr\s+(create\b|edit\b[^\n]*\s(--body|--body-file|-b|-F)\b)/;

const isPrSkill = (name) => name === "pr" || name.endsWith(":pr");

const readInput = () => {
  try {
    return JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return null;
  }
};

const transcriptOf = (input) => {
  const main = input.transcript_path;
  if (typeof main !== "string") return null;
  if (typeof input.agent_id === "string") {
    const session = basename(main, ".jsonl");
    const agent = join(
      dirname(main),
      session,
      "subagents",
      `agent-${input.agent_id}.jsonl`,
    );
    if (existsSync(agent)) return agent;
  }
  return existsSync(main) ? main : null;
};

const isOwnMessage = (line) => {
  try {
    const type = JSON.parse(line)?.type;
    return type === "user" || type === "assistant";
  } catch {
    return false;
  }
};

const blocksOf = (line) => {
  try {
    const content = JSON.parse(line)?.message?.content;
    return Array.isArray(content)
      ? content
      : typeof content === "string"
        ? [content]
        : [];
  } catch {
    return [];
  }
};

const lastIndexes = (transcript, current) => {
  let skill = -1;
  const bodies = new Map();
  const failed = new Set();
  readFileSync(transcript, "utf8")
    .split("\n")
    .forEach((line, index) => {
      if (!isOwnMessage(line)) return;
      for (const block of blocksOf(line)) {
        if (typeof block === "string") {
          const typed = /<command-name>\/([\w:-]+)<\/command-name>/.exec(block);
          if (typed && isPrSkill(typed[1])) skill = index;
          continue;
        }
        if (block?.type === "tool_result" && block.is_error === true) {
          failed.add(block.tool_use_id);
        }
        if (block?.type !== "tool_use") continue;
        if (
          block.name === "Skill" &&
          isPrSkill(String(block.input?.skill ?? ""))
        ) {
          skill = index;
        }
        if (
          block.name === "Bash" &&
          block.id !== current &&
          writesPullRequestBody.test(String(block.input?.command ?? ""))
        ) {
          bodies.set(block.id, index);
        }
      }
    });
  const written = [...bodies]
    .filter(([id]) => !failed.has(id))
    .map(([, index]) => index);
  return { skill, body: Math.max(-1, ...written) };
};

const input = readInput();
const command = String(input?.tool_input?.command ?? "");
if (!writesPullRequestBody.test(command)) process.exit(0);

const transcript = transcriptOf(input);
if (transcript === null) process.exit(0);

const { skill, body } = lastIndexes(transcript, input.tool_use_id);
if (skill >= 0 && skill > body) process.exit(0);

const lead =
  skill >= 0
    ? [
        "Blocked: a pull request body was already written since the last `pr` Skill invocation.",
        'Each body write needs its own invocation of the `pr` Skill (AGENTS.md, "Before opening a PR").',
        "Invoking the Skill tool with skill `mattpocock-skills:pr` again lets the next write through; then write the body to its template:",
      ]
    : [
        'Blocked: a pull request body is written with the `pr` Skill (AGENTS.md, "Before opening a PR").',
        "Invoke the Skill tool with skill `mattpocock-skills:pr` first, then write the body to its template:",
      ];

process.stderr.write(
  [
    ...lead,
    "`## Summary`, `## Evidence`, `## Merge Danger`, in that order. Anything else the pull request must",
    "record goes in sections of its own after `## Merge Danger`. Then run this command again.",
  ].join("\n") + "\n",
);
process.exit(2);
