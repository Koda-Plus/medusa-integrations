/**
 * The content Medusa hands a file provider is a string: base64 since 2.13,
 * a "binary" string before, plain text from code that writes a CSV.
 */
export function decodeContent(content: string): Buffer {
  const base64 = Buffer.from(content, "base64")
  if (base64.toString("base64") === content) return base64
  /* Bytes as characters: nothing above 0xFF and control characters no text has. */
  // eslint-disable-next-line no-control-regex
  const binary = !/[^\u0000-\u00ff]/.test(content) && /[\u0000-\u0008\u000e-\u001f]/.test(content)
  return Buffer.from(content, binary ? "latin1" : "utf8")
}
