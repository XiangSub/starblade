// The release key. Installed copies only accept updates signed with it (electron/feed.cjs).
// The private half stays outside the repository and never leaves this machine.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const keyFile = process.env.STARBLADE_SIGNING_KEY || path.join(os.homedir(), ".config/starblade/update-signing-key.pem");

export function loadPrivateKey() {
  if (!fs.existsSync(keyFile)) throw Error(`Signing key not found: ${keyFile}. Installed games only accept updates signed with it.`);
  return crypto.createPrivateKey(fs.readFileSync(keyFile));
}

export function checkKeyPair(privateKey, publicKey) {
  const own = crypto.createPublicKey(privateKey).export({ type: "spki", format: "pem" }).trim();
  if (own !== publicKey.trim()) throw Error("Signing key does not match electron/update-key.cjs");
}

export function writeSigned(file, manifest, privateKey) {
  const data = Buffer.from(JSON.stringify(manifest));
  fs.writeFileSync(file, data);
  fs.writeFileSync(file + ".sig", crypto.sign(null, data, privateKey).toString("base64") + "\n");
}
