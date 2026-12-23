import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "@medusajs/ui"
import type { StatusResponse } from "../../modules/bunny/lib/contract"
import { errorText, uploadFile, useBunnyRefresh } from "./bunny-api"
import { bytes, useLocale } from "./bunny-ui"

/** Uploads files one after another and says what went wrong with each one that did not go. */
export function useUpload(status: StatusResponse | undefined) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const refresh = useBunnyRefresh()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const upload = async (folder: string, files: File[]): Promise<string[]> => {
    if (!status?.configured || !files.length || progress) return []
    const { maxUploadBytes } = status.options
    const keys: string[] = []
    let demo = false
    for (const [i, file] of files.entries()) {
      setProgress({ done: i + 1, total: files.length })
      const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
      const refused = !status.extensions.includes(extension) ? t("upload.type") : file.size > maxUploadBytes ? t("upload.size", { size: bytes(maxUploadBytes, locale) }) : null
      try {
        if (refused) throw new Error(refused)
        const r = await uploadFile(folder, file)
        demo = r.demo
        keys.push(r.key)
      } catch (err) {
        toast.error(t("upload.failed", { name: file.name, message: errorText(err, t) }))
      }
    }
    setProgress(null)
    if (keys.length) toast.success(t("upload.done", { count: keys.length }), demo ? { description: t("upload.demo") } : undefined)
    await refresh()
    return keys
  }
  return { upload, progress }
}

export const acceptOf = (status: StatusResponse | undefined): string => (status?.extensions ?? []).map((e) => `.${e}`).join(",")
