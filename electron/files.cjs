// Small file helpers shared by both updaters.
const fs = require("node:fs");

const RENAME_ATTEMPTS = 25;
const RENAME_PAUSE_MS = 200;

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}

// Windows virus scanners keep freshly written files open for a moment, which makes a rename fail.
async function rename(from, to) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fs.promises.rename(from, to);
    } catch (error) {
      if (attempt === RENAME_ATTEMPTS || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
      await new Promise(resolve => setTimeout(resolve, RENAME_PAUSE_MS));
    }
  }
}

module.exports = { readJSON, rename };
