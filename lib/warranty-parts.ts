import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Only the trailing fragment is staged. Its one-time key is returned to the
// submitting form and never stored with the encrypted fragment.
export function sealTail(data: Buffer) {
  if (!data.length || data.length > 2000000)
    throw Error("Invalid video fragment size");
  const key = randomBytes(32),
    iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const bytes = Buffer.concat([
    iv,
    cipher.update(data),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return { bytes, key: key.toString("base64url") };
}
export function joinVideo(first: File, bytes: Buffer, key: string) {
  if (first.size !== 4000000 || bytes.length <= 28 || bytes.length > 2000028)
    throw Error("Invalid video fragment size");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(key, "base64url"),
    bytes.subarray(0, 12),
  );
  cipher.setAuthTag(bytes.subarray(-16));
  const tail = Buffer.concat([
    cipher.update(bytes.subarray(12, -16)),
    cipher.final(),
  ]);
  return new File([first, new Uint8Array(tail)], first.name, {
    type: first.type,
  });
}
