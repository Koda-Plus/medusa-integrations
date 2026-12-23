import { randomBytes } from "node:crypto"

export type FileKind = "image" | "document" | "video" | "other"

const KINDS: Record<string, FileKind> = {
  jpg: "image", jpeg: "image", png: "image", webp: "image", avif: "image", gif: "image", svg: "image",
  pdf: "document", doc: "document", docx: "document", xls: "document", xlsx: "document", csv: "document", txt: "document",
  mp4: "video", webm: "video", mov: "video",
  zip: "other", dwg: "other", dxf: "other", step: "other", stp: "other", stl: "other", ai: "other", eps: "other", psd: "other",
}

/** What the panel takes. No HTML and no scripts: the address is on the store's own CDN hostname. */
export const PANEL_EXTENSIONS = Object.keys(KINDS)

/** The folder for a file uploaded through Medusa (a product photo, a document). */
export const FOLDER_OF: Record<FileKind, string> = { image: "images", document: "documents", video: "videos", other: "other" }

export const extensionOf = (name: string): string => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? ""
export const kindOf = (name: string): FileKind => KINDS[extensionOf(name)] ?? "other"

const LETTERS: Record<string, string> = { ł: "l", Ł: "l", ß: "ss", ø: "o", Ø: "o", æ: "ae", Æ: "ae", đ: "d", Đ: "d" }

/** Readable in an address: lower case, no accents, no spaces. */
export function slug(text: string): string {
  return text
    .replace(/[łŁßøØæÆđĐ]/g, (c) => LETTERS[c])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "")
}

/** Multipart forms hand over the name byte by byte ("zdjÄcie"); read it back as UTF-8 when it is one. */
export function repairName(name: string): string {
  if (/[^\u0000-\u00ff]/.test(name)) return name
  const utf8 = Buffer.from(name, "latin1").toString("utf8")
  return utf8.includes("\ufffd") ? name : utf8
}

/**
 * A new name with a random suffix. The CDN keeps a file for days, so a photo
 * replaced under the same name would show the old one; the suffix also marks
 * the file as uploaded by this store. Private files get one nobody can guess.
 */
export function newName(original: string, secret = false): string {
  const name = repairName(String(original ?? "").split(/[\\/]/).pop() ?? "")
  const ext = extensionOf(name)
  const stem = slug(ext ? name.slice(0, -ext.length - 1) : name) || "file"
  return `${stem}-${randomBytes(secret ? 16 : 4).toString("hex")}${ext ? `.${ext}` : ""}`
}

/** Uploaded by this store: the name ends with the suffix of `newName`. */
export const isOwn = (name: string): boolean => /-(?:[0-9a-f]{8}|[0-9a-f]{32})(?:\.[a-z0-9]{1,8})?$/.test(name)

const TYPE = /^[\w.+-]+\/[\w.+-]+$/
export const contentType = (type: unknown): string => (typeof type === "string" && TYPE.test(type) ? type : "application/octet-stream")
