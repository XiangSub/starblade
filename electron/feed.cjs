// Where installed copies look for updates, and how they check what they find.
// Every manifest is signed with the release key (scripts/release.mjs, scripts/build-site.mjs),
// so the web host only delivers bytes and cannot change the game.
const crypto = require("node:crypto");

const site = "https://ensis.pages.dev/";
const appId = "com.starblade.game";
const MAX_MANIFEST_BYTES = 2e6;
const MAX_SIGNATURE_BYTES = 1000;

// Nothing is verified until it has been read, so a hostile host must not be able to fill the memory.
async function readCapped(response, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body || []) {
    size += chunk.length;
    if (size > limit) throw Error("Response too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function readSigned(data, signature, key) {
  let valid = false;
  try { valid = crypto.verify(null, data, key, Buffer.from(String(signature).trim(), "base64")); } catch {}
  if (!valid) throw Error("Bad update signature");
  const manifest = JSON.parse(data.toString("utf8"));
  if (manifest.app !== appId) throw Error("Update for another app");
  return manifest;
}

// Downloads feed/updates/<name> with its signature. Resolves to null when nothing is published there.
async function fetchSigned({ request, feed, name, key }) {
  const get = async (url, limit) => {
    const response = await request(url, { signal: AbortSignal.timeout(60000), cache: "no-store", credentials: "omit" });
    if (response.status === 404) return null;
    if (!response.ok) throw Error("HTTP " + response.status);
    return readCapped(response, limit);
  };
  const url = feed + "updates/" + name;
  const data = await get(url, MAX_MANIFEST_BYTES), signature = data && await get(url + ".sig", MAX_SIGNATURE_BYTES);
  return signature ? readSigned(data, signature, key) : null;
}

module.exports = { site, appId, readCapped, readSigned, fetchSigned };
