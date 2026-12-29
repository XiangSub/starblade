// Reads a commit without touching the working folder, where someone may be halfway through a change.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1e8 }).trim();

// build is the commit time. It grows with every commit, so installed games can tell newer from older.
export function describeCommit(ref = "HEAD") {
  const [revision, build] = git("show", "-s", "--format=%H %ct", ref + "^{commit}").split(" ");
  return { revision, build: Number(build), version: JSON.parse(git("show", revision + ":package.json")).version };
}

export function exportCommit(revision, names, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const tar = path.join(dest, "commit.tar");
  git("archive", "--format=tar", "--output=" + tar, revision, "--", ...names);
  execFileSync("tar", ["-xf", "commit.tar"], { cwd: dest });
  fs.rmSync(tar);
}
