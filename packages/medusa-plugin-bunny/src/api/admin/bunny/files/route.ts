import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PAGE_SIZE } from "../../../../modules/bunny/lib/constants"
import type { FileSort, FileState } from "../../../../modules/bunny/lib/contract"
import type { FileKind } from "../../../../modules/bunny/lib/names"
import { deleteFromBunny, listBunnyFiles, uploadToBunny } from "../../../../workflows/bunny/files"
import { runtimeOf } from "../../../../workflows/bunny/runtime"
import { intParam, oneOf, query, readBody, respond, strParam, wantsFresh } from "../helpers"

/**
 * GET /admin/bunny/files?folder=&q=&kind=image|document|video|other&state=used|unused|heavy&sort=newest|largest|name&offset=&limit=
 *
 * One folder with what uses each file. A search or a filter goes through the
 * folders below as well.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const q = query(req)
  await respond(req, res, () =>
    listBunnyFiles(req.scope, {
      folder: strParam(q.folder),
      q: strParam(q.q).slice(0, 100),
      kind: oneOf<FileKind>(q.kind, ["image", "document", "video", "other"]),
      state: oneOf<FileState>(q.state, ["used", "unused", "heavy"]),
      sort: oneOf<FileSort>(q.sort, ["newest", "largest", "name"]) || "newest",
      offset: intParam(q.offset, 0),
      limit: intParam(q.limit, PAGE_SIZE),
      fresh: wantsFresh(req),
    }),
  )
}

/** PUT /admin/bunny/files?folder=&name=&type=: the file is the body, no form, so a video is not turned into base64. */
export async function PUT(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const q = query(req)
  await respond(
    req,
    res,
    async () => {
      const content = await readBody(req, runtimeOf(req.scope).o.maxUploadBytes)
      return uploadToBunny(req.scope, { folder: strParam(q.folder), name: strParam(q.name), type: strParam(q.type), content })
    },
    201,
  )
}

/** DELETE /admin/bunny/files?key=: one file that nothing uses, checked right before. */
export async function DELETE(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  await respond(req, res, () => deleteFromBunny(req.scope, strParam(query(req).key)))
}
