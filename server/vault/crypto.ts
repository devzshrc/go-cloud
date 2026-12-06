import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { env } from "@/server/env";

// AES-256-GCM. The key is derived from VAULT_KEY (distinct from CORSAIR_KEK) and each record is
// bound to its owner, project, and id through the additional authenticated data.
function key() {
  return Buffer.from(hkdfSync("sha256", Buffer.from(env.vaultKey, "base64"), "gcd-vault", "credential-v1", 32));
}

export type VaultBinding = { ownerId: string; projectNumber: string; credentialId: string };
const aad = (b: VaultBinding) => Buffer.from(`${b.ownerId}|${b.projectNumber}|${b.credentialId}`);

export function seal(plaintext: string, binding: VaultBinding): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(aad(binding));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

export function open(sealed: string, binding: VaultBinding): string {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAAD(aad(binding));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}
