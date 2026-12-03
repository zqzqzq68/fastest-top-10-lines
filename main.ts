// Fastest Top-10 Most Frequent Lines — make.fun bounty entry.
//
// Contract (from the bounty brief and the kit's RULES.txt):
//   - Read the case text from /input/<id>.in (the only file in /input);
//     standard input is closed and standard output is not read.
//   - Write the answer to /output/<id>.out.
//   - Under the kit's process driver the mounts arrive as environment
//     variables instead: MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR name
//     the host directories, and in the grader's container they hold
//     "/input" and "/output" themselves. So read the variables first
//     and fall back to the container paths.
//   - Lines are split on the byte LF (0x0A) only. The last line may or may
//     not end with LF; a text ending with LF has no extra line after it;
//     an empty text has no lines. Empty lines (zero bytes between two LFs,
//     or a leading LF) are ignored and do not count.
//   - Lines are compared byte for byte: case-sensitive, whitespace
//     significant, nothing trimmed, a CR byte is part of its line.
//   - The answer is up to 10 lines, each `count line` — the count as a
//     decimal integer, exactly one space, then the line's bytes verbatim,
//     each answer line ending with LF.
//   - Order: count highest first; equal counts are ordered by the line in
//     byte order (compare byte by byte; a shorter line that is a prefix of
//     a longer one comes first).
//   - Fewer than 10 distinct non-empty lines: print them all; none: print
//     nothing.
//
// Speed notes: the whole input is read as one Buffer. Lines are located
// with Buffer.indexOf (C speed, no per-byte JS loop) and each line is
// keyed by its Latin-1 decoding — one JS character per byte, so the
// ordinary string comparison `<` is exactly byte order (unlike UTF-16
// order, which would misorder characters above U+FFFF). Counting is a
// single Map pass; only the top 10 are kept after one full sort of the
// distinct lines, which is cheap (at most ~100k distinct lines in the
// hidden tests). The answer is written back with Latin-1 encoding so the
// bytes round-trip exactly.
import * as fs from "node:fs";
import * as path from "node:path";

const LF = 10;
const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function readInput(): { data: Buffer; id: string | null } {
  try {
    const names = fs.readdirSync(INPUT_DIR);
    let file: string | null = null;
    for (const name of names) {
      if (name.endsWith(".in")) {
        file = name;
        break;
      }
    }
    if (file === null && names.length > 0) {
      file = names[0];
    }
    if (file !== null) {
      return { data: fs.readFileSync(path.join(INPUT_DIR, file)), id: file };
    }
  } catch {
    // INPUT_DIR is missing or unreadable: fall through to stdin.
  }
  return { data: fs.readFileSync(0), id: null };
}

function main(): void {
  const { data, id } = readInput();

  // Count every non-empty line. buf.toString("latin1", start, end) makes
  // one string per line with exactly one character per byte, so the Map
  // keys compare byte for byte and the sort below is byte order.
  const counts = new Map<string, number>();
  const len = data.length;
  let start = 0;
  for (;;) {
    const nl = data.indexOf(LF, start);
    const end = nl === -1 ? len : nl;
    if (end > start) {
      const line = data.toString("latin1", start, end);
      counts.set(line, (counts.get(line) ?? 0) + 1);
    }
    if (nl === -1) {
      break;
    }
    start = nl + 1;
  }

  // Highest count first; ties broken by line in byte order. Latin-1
  // strings compare by code unit, and every code unit here is one byte,
  // so `<` is byte order (a prefix sorts before the longer line).
  const ranked = [...counts.entries()];
  ranked.sort((a, b) => {
    if (b[1] !== a[1]) {
      return b[1] - a[1];
    }
    if (a[0] < b[0]) {
      return -1;
    }
    if (a[0] > b[0]) {
      return 1;
    }
    return 0;
  });

  // Emit at most 10 lines as `count line`, LF-terminated, written back
  // with Latin-1 so each line's bytes are exactly the input's bytes.
  let out = "";
  const top = ranked.length > 10 ? 10 : ranked.length;
  for (let i = 0; i < top; i++) {
    out += ranked[i][1] + " " + ranked[i][0] + "\n";
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const outName =
    id !== null ? id.replace(/\.in$/, "") + ".out" : "answer.out";
  fs.writeFileSync(path.join(OUTPUT_DIR, outName), out, "latin1");
}

main();
