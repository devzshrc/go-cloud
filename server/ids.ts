import "server-only";
import { createHash, randomBytes } from "node:crypto";

export const newId = (prefix: string) => `${prefix}_${randomBytes(12).toString("base64url")}`;
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
