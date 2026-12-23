import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { ArrowUpTray, CheckMini, Photo } from "@medusajs/icons"
import { Button, FocusModal, Heading, Text, clx } from "@medusajs/ui"
import { acceptOf, useUpload } from "./bunny-upload"
import { useBunnyFiles, useBunnyStatus } from "./bunny-api"
import { EmptyState, SearchInput, useDebouncedValue } from "./bunny-blocks"
import { Folders } from "./bunny-files"
import { KitFetchingBar, KitLoading } from "./bunny-kit"
import { Pages, Thumb, bytes, useLocale } from "./bunny-ui"

const PAGE = 60

/**
 * Choose photos that are already on Bunny, or upload new ones on the spot.
 * Used by the product card; the page that opens it decides what to do with
 * the chosen keys.
 */
export function PhotoPicker({ open, onOpenChange, onPick, busy }: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (keys: string[]) => void; busy: boolean }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const status = useBunnyStatus()
  const [folder, setFolder] = useState("")
  const [typed, setTyped] = useState("")
  const q = useDebouncedValue(typed.trim())
  const [offset, setOffset] = useState(0)
  const [chosen, setChosen] = useState<string[]>([])
  const input = useRef<HTMLInputElement>(null)
  const { upload, progress } = useUpload(status.data)
  useEffect(() => setOffset(0), [folder, q])
  useEffect(() => {
    if (open) setChosen([])
  }, [open])
  /* All photos under the folder: product photos sit in `images`, and nobody should have to know that. */
  const query = useBunnyFiles({ folder, q, kind: "image", state: "", sort: "newest", offset, limit: PAGE }, open)
  const level = useBunnyFiles({ folder, q: "", kind: "", state: "", sort: "newest", offset: 0, limit: 1 }, open)
  const toggle = (key: string) => setChosen((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]))

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModal.Content>
        <FocusModal.Header>
          <div className="flex w-full items-center justify-end gap-2">
            <Button size="small" variant="secondary" isLoading={Boolean(progress)} onClick={() => input.current?.click()}>
              <ArrowUpTray />
              {progress ? t("upload.progress", progress) : t("actions.upload")}
            </Button>
            <Button size="small" disabled={!chosen.length} isLoading={busy} onClick={() => onPick(chosen)}>
              {t("picker.add")}
            </Button>
          </div>
        </FocusModal.Header>
        <FocusModal.Body className="flex flex-col divide-y overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div>
              <FocusModal.Title asChild>
                <Heading level="h2">{t("picker.title")}</Heading>
              </FocusModal.Title>
              <FocusModal.Description asChild>
                <Text size="small" className="text-ui-fg-subtle">
                  {chosen.length ? t("picker.selected", { count: chosen.length }) : t("picker.choose")}
                </Text>
              </FocusModal.Description>
            </div>
            <SearchInput value={typed} onChange={setTyped} placeholder={t("files.search")} />
          </div>
          {folder || level.data?.folders.length ? <Folders data={level.data} folder={folder} onFolder={setFolder} showChildren={!q} /> : null}
          <KitFetchingBar active={query.isFetching && Boolean(query.data)} />
          {!query.data ? (
            <KitLoading label={t("loading")} />
          ) : query.data.files.length ? (
            <div className="grid grid-cols-2 gap-3 px-6 py-4 sm:grid-cols-4 lg:grid-cols-6">
              {query.data.files.map((f) => {
                const on = chosen.includes(f.key)
                return (
                  <button key={f.key} type="button" aria-pressed={on} onClick={() => toggle(f.key)} className={clx("relative flex min-w-0 flex-col gap-y-1.5 rounded-lg border p-1.5 text-left outline-none focus-visible:shadow-borders-focus", on ? "border-ui-border-interactive shadow-borders-interactive-with-active" : "border-ui-border-base")}>
                    <Thumb src={f.thumb} kind={f.kind} className="aspect-square w-full" />
                    <span className="txt-compact-xsmall truncate text-ui-fg-base" title={f.name}>
                      {f.name}
                    </span>
                    <span className={clx("txt-compact-xsmall", f.heavy ? "text-ui-tag-orange-text" : "text-ui-fg-muted")}>{bytes(f.size, locale)}</span>
                    {on ? (
                      <span className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-full bg-ui-bg-interactive text-ui-fg-on-color">
                        <CheckMini />
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          ) : (
            <EmptyState icon={<Photo />} title={t(q ? "files.emptyFilter" : "files.empty")} />
          )}
          {query.data ? <Pages offset={query.data.offset} limit={query.data.limit} total={query.data.count} onChange={setOffset} /> : null}
        </FocusModal.Body>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={acceptOf(status.data)}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ""
            void upload(folder, files).then((keys) => setChosen((c) => [...c, ...keys.filter((k) => /\.(jpe?g|png|webp|avif|gif|svg)$/.test(k))]))
          }}
        />
      </FocusModal.Content>
    </FocusModal>
  )
}
