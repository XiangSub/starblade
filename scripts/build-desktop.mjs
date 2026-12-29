// Runs electron-builder and records in app.asar which commit the game came from and when it was made,
// so an installed copy can tell whether the website has something newer.
// scripts/release.mjs builds from an exported commit and names it in STARBLADE_REVISION.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { describeCommit } from "./commit.mjs";

const require = createRequire(import.meta.url);
const options = process.argv.slice(2);
try {
  const { revision, build } = describeCommit(process.env.STARBLADE_REVISION);
  options.push("-c.extraMetadata.starbladeRevision=" + revision, "-c.extraMetadata.starbladeBuild=" + build);
} catch {
  console.warn("No Git revision. This copy will not update its content.");
}
execFileSync(process.execPath, [require.resolve("electron-builder/cli.js"), ...options], { stdio: "inherit" });
