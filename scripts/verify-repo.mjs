// Fails if any tracked or not-ignored file looks like GRID data or a derivative.
import { execSync } from "node:child_process";

const files = execSync("git ls-files --cached --others --exclude-standard", {
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

const forbidden = [
  /\.zst$/i,
  /\.jsonl$/i,
  /\.parquet$/i,
  /\.duckdb(\.wal)?$/i,
  /(^|\/)meta\//i,
  /(^|\/)stl-data\//i,
  /(^|\/)research\/backtest\//i,
  /(^|\/)public\/local\//i,
  /(^|\/)data\/artifacts\//i,
  /backtest\.result\.json$/i,
];

const bad = files.filter((f) => forbidden.some((re) => re.test(f)));

if (bad.length > 0) {
  console.error("verify:repo FAILED. Forbidden files (data license):");
  for (const f of bad) console.error("  - " + f);
  process.exit(1);
}
console.log(`verify:repo OK (${files.length} files checked)`);
