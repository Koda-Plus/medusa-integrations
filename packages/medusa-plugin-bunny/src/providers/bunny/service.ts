import { createRequire } from "node:module"
import path from "node:path"
import { PassThrough, Readable } from "node:stream"
import type { ReadableStream } from "node:stream/web"
import type { FileTypes, IFileProvider, Logger } from "@medusajs/framework/types"
import { AbstractFileProviderService, MedusaError } from "@medusajs/framework/utils"
import { KEY_PREFIX, PRIVATE_PREFIX } from "../../modules/bunny/lib/constants"
import { decodeContent } from "../../modules/bunny/lib/content"
import { isBunnyError } from "../../modules/bunny/lib/errors"
import { FOLDER_OF, contentType, extensionOf, kindOf, newName } from "../../modules/bunny/lib/names"
import { missingOptions, resolveOptions, type BunnyPluginOptions, type ResolvedBunnyOptions } from "../../modules/bunny/lib/options"
import { checkedKey, keyIn, publicUrl } from "../../modules/bunny/lib/paths"
import { announceProvider } from "../../modules/bunny/lib/provider-mark"
import { privateLink } from "../../modules/bunny/lib/signing"
import { HttpStorage } from "../../modules/bunny/lib/storage"

/**
 * Medusa's files on Bunny.
 *
 * Medusa allows one file provider, and a CDN is public, so this one sorts the
 * files itself:
 *   public   (product photos, documents) go to the store's folder on Bunny,
 *            their key starts with `bunny:`;
 *   private  (order exports with customers' data, import files) go to a second
 *            storage zone without a pull zone (`bunny-private:`), or to the
 *            fallback provider. With neither they are refused: never on the CDN;
 *   older    files, uploaded before Bunny, stay with the fallback provider.
 */

type Provider = IFileProvider & Required<Pick<IFileProvider, "getPresignedUploadUrl">>
type ProviderClass = new (container: Record<string, unknown>, options: Record<string, unknown>) => Provider
type Place = { storage: HttpStorage; key: string; open: boolean }

/** The CDN shares a domain with the store at times, so no page and no script goes there. */
const REFUSED = ["html", "htm", "xhtml", "shtml", "js", "mjs", "php"]

function loadFallback(input: BunnyPluginOptions["fallback"], container: Record<string, unknown>): Provider | null {
  if (!input?.resolve) return null
  /* Resolved from the app, not from this package: the provider is the app's dependency. */
  const loaded = typeof input.resolve === "string" ? createRequire(path.join(process.cwd(), "medusa-config.js"))(input.resolve) : input.resolve
  const services = ((loaded as { default?: { services?: ProviderClass[] } }).default ?? (loaded as { services?: ProviderClass[] })).services
  if (!services?.[0]) throw new Error("[bunny] The fallback option does not name a file provider, e.g. { resolve: \"@medusajs/medusa/file-s3\" }")
  return new services[0](container, input.options ?? {})
}

export default class BunnyFileProviderService extends AbstractFileProviderService {
  static identifier = "bunny"

  private readonly o: ResolvedBunnyOptions
  private readonly logger: Logger
  private readonly storage: HttpStorage | null
  private readonly privateStorage: HttpStorage | null
  private readonly fallback: Provider | null

  constructor(container: Record<string, unknown> & { logger: Logger }, options: BunnyPluginOptions) {
    super()
    this.o = resolveOptions(options)
    this.logger = container.logger
    /* Medusa's container throws for a name it does not know, so the fallback gets the logger only. */
    this.fallback = loadFallback(options?.fallback, { logger: container.logger })
    this.storage = !this.o.demo && missingOptions(this.o).length === 0 ? new HttpStorage(this.o, this.o.timeoutMs) : null
    this.privateStorage = this.o.privateZone && !this.o.demo ? new HttpStorage(this.o.privateZone, this.o.timeoutMs) : null
    announceProvider({ active: Boolean(this.storage) })
    if (!this.storage) this.logger.warn(`[bunny] The file provider is not connected${this.fallback ? ": files go to the fallback provider" : " and has no fallback: uploads will fail"}.`)
  }

  /** Nothing to check here: a missing value shows in the admin and never stops the boot. */
  static validateOptions(): void {}

  private async run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (e) {
      if (!isBunnyError(e)) throw e
      this.logger.error(`[bunny] ${e.message}`)
      throw new MedusaError(e.code === "not_found" ? MedusaError.Types.NOT_FOUND : e.status < 500 ? MedusaError.Types.INVALID_DATA : MedusaError.Types.UNEXPECTED_STATE, e.message)
    }
  }

  private other(): Provider {
    if (this.fallback) return this.fallback
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      this.storage
        ? "Private files (exports, imports) have no storage: set privateZone or fallback in the options of Bunny by Koda Plus. They never go to the public CDN."
        : "Bunny by Koda Plus is not connected and has no fallback provider: open Bunny in the admin to finish the setup.",
    )
  }

  /** The place for a new file, or null when the fallback takes it. */
  private placeFor(filename: string, access: string | undefined): Place | null {
    if (!filename) throw new MedusaError(MedusaError.Types.INVALID_DATA, "The file has no name")
    if (access === "public") {
      if (!this.storage) return null
      if (REFUSED.includes(extensionOf(filename))) throw new MedusaError(MedusaError.Types.INVALID_DATA, "Pages and scripts do not go to the CDN")
      return { storage: this.storage, key: keyIn(this.o, `${FOLDER_OF[kindOf(filename)]}/${newName(filename)}`), open: true }
    }
    return this.privateStorage ? { storage: this.privateStorage, key: `private/${newName(filename, true)}`, open: false } : null
  }

  private placeOf(fileKey: string | undefined): Place | null {
    if (fileKey?.startsWith(PRIVATE_PREFIX) && this.privateStorage) return { storage: this.privateStorage, key: fileKey.slice(PRIVATE_PREFIX.length), open: false }
    if (fileKey?.startsWith(KEY_PREFIX) && this.storage) return { storage: this.storage, key: checkedKey(this.o, fileKey.slice(KEY_PREFIX.length)), open: true }
    return null
  }

  private result(place: Place): FileTypes.ProviderFileResultDTO {
    return place.open ? { url: publicUrl(this.o, place.key), key: `${KEY_PREFIX}${place.key}` } : { url: this.link("get", place.key), key: `${PRIVATE_PREFIX}${place.key}` }
  }

  private link(action: "get" | "put", key: string): string {
    if (!this.o.backendUrl) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Links to private files need the backend's address: set backendUrl in the options of Bunny by Koda Plus, or MEDUSA_BACKEND_URL")
    return privateLink(this.o.backendUrl, this.o.privateZone!.password, action, key)
  }

  async upload(file: FileTypes.ProviderUploadFileDTO): Promise<FileTypes.ProviderFileResultDTO> {
    const place = await this.run(async () => this.placeFor(file?.filename, file?.access))
    if (!place) return this.other().upload(file)
    await this.run(() => place.storage.put(place.key, decodeContent(file.content), contentType(file.mimeType)))
    return this.result(place)
  }

  async getUploadStream(data: FileTypes.ProviderUploadStreamDTO) {
    const place = await this.run(async () => this.placeFor(data?.filename, data?.access))
    if (!place) return this.other().getUploadStream(data)
    const { url, key } = this.result(place)
    const writeStream = new PassThrough()
    const promise = (async () => {
      const parts: Buffer[] = []
      for await (const chunk of writeStream) parts.push(Buffer.from(chunk))
      await this.run(() => place.storage.put(place.key, Buffer.concat(parts), contentType(data.mimeType)))
      return { url, key }
    })()
    return { writeStream, promise, url, fileKey: key }
  }

  async delete(files: FileTypes.ProviderDeleteFileDTO | FileTypes.ProviderDeleteFileDTO[]): Promise<void> {
    const rest: FileTypes.ProviderDeleteFileDTO[] = []
    /* One after another: each delete reads the folder first, and Bunny lists five at a time. */
    for (const file of Array.isArray(files) ? files : [files]) {
      const place = await this.run(async () => this.placeOf(file.fileKey))
      if (place) await this.run(() => place.storage.remove(place.key))
      else rest.push(file)
    }
    if (rest.length) await this.other().delete(rest)
  }

  async getPresignedDownloadUrl(file: FileTypes.ProviderGetFileDTO): Promise<string> {
    const place = await this.run(async () => this.placeOf(file.fileKey))
    return place ? this.result(place).url : this.other().getPresignedDownloadUrl(file)
  }

  /** The admin's imports: the browser sends the file itself, always a private one. */
  async getPresignedUploadUrl(data: FileTypes.ProviderGetPresignedUploadUrlDTO): Promise<FileTypes.ProviderFileResultDTO> {
    if (!this.privateStorage) return this.other().getPresignedUploadUrl(data)
    if (!data?.filename) throw new MedusaError(MedusaError.Types.INVALID_DATA, "The file has no name")
    const key = `private/${newName(data.filename, true)}`
    return { url: this.link("put", key), key: `${PRIVATE_PREFIX}${key}` }
  }

  async getDownloadStream(file: FileTypes.ProviderGetFileDTO): Promise<Readable> {
    const place = await this.run(async () => this.placeOf(file.fileKey))
    if (!place) return this.other().getDownloadStream(file)
    const res = await this.run(() => place.storage.get(place.key))
    return Readable.fromWeb(res.body as unknown as ReadableStream)
  }

  async getAsBuffer(file: FileTypes.ProviderGetFileDTO): Promise<Buffer> {
    const place = await this.run(async () => this.placeOf(file.fileKey))
    if (!place) return this.other().getAsBuffer(file)
    const res = await this.run(() => place.storage.get(place.key))
    return Buffer.from(await res.arrayBuffer())
  }
}
