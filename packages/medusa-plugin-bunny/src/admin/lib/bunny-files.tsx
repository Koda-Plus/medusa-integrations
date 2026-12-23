import { useEffect, useState, type DragEvent } from "react"
import { useTranslation } from "react-i18next"
import { ArrowUpRightOnBox, ArrowUpTray, CursorArrowRays, DocumentText, ExclamationCircle, Folder, Link, ListBullet, Photo, SquareTwoStack, Trash } from "@medusajs/icons"
import { Button, Drawer, InlineTip, Select, Table, Text, clx, toast, usePrompt } from "@medusajs/ui"
import type { FileDto, FileSort, FileState, FileUse, FilesResponse, StatusResponse } from "../../modules/bunny/lib/contract"
import type { FileKind } from "../../modules/bunny/lib/names"
import { deleteFile, errorText, purgeCache, useBunnyFiles, useBunnyRefresh, type FilesParams } from "./bunny-api"
import { EmptyState, FilterBar, FilterButton, FilterDivider, RowActions, SearchInput, Section, ToneBadge, useDebouncedValue } from "./bunny-blocks"
import { KitFetchingBar, KitLoading } from "./bunny-kit"
import { Pages, Thumb, bytes, day, useLocale } from "./bunny-ui"

export type FilesFilter = "" | "image" | "document" | "unused" | "heavy"
export const FILE_FILTERS: readonly FilesFilter[] = ["image", "document", "unused", "heavy"]

const kindOfFilter = (f: FilesFilter): FileKind | "" => (f === "image" || f === "document" ? f : "")
const stateOfFilter = (f: FilesFilter): FileState | "" => (f === "unused" || f === "heavy" ? f : "")

const PAGE = 24

/** Everything one can do with a file, the same from the row and from the drawer. */
function useFileActions(status: StatusResponse, onGone: () => void) {
  const { t } = useTranslation("bunny")
  const prompt = usePrompt()
  const refresh = useBunnyRefresh()
  const [busy, setBusy] = useState<string | null>(null)
  const run = async (name: string, work: () => Promise<void>) => {
    setBusy(name)
    try {
      await work()
    } catch (err) {
      toast.error(errorText(err, t))
    } finally {
      setBusy(null)
    }
  }
  return {
    busy,
    canDelete: (f: FileDto) => status.options.allowDelete && !f.uses.length && (f.own || !status.options.deleteOnlyOwn),
    copy: async (f: FileDto) => {
      try {
        await navigator.clipboard.writeText(f.url)
        toast.success(t("detail.copied"))
      } catch {
        toast.error(t("detail.noCopy"))
      }
    },
    purge: (f: FileDto) =>
      run("purge", async () => {
        const r = await purgeCache({ key: f.key })
        toast.success(t("purge.done"), r.demo ? { description: t("purge.demo") } : undefined)
      }),
    remove: async (f: FileDto) => {
      const yes = await prompt({ title: t("remove.title", { name: f.name }), description: t("remove.text"), confirmText: t("actions.delete"), cancelText: t("actions.cancel"), variant: "danger" })
      if (!yes) return
      await run("delete", async () => {
        const r = await deleteFile(f.key)
        toast.success(t(!r.deleted ? "remove.gone" : r.purged ? "remove.done" : "remove.kept"))
        onGone()
        await refresh()
      })
    },
  }
}

function Uses({ file, checked }: { file: FileDto; checked: boolean }) {
  const { t } = useTranslation("bunny")
  /* One product shows a photo in its gallery and as the main one: one name is enough here. */
  const names = [...new Map(file.uses.map((u) => [`${u.href}|${u.title}`, u])).values()]
  if (!names.length) return checked ? <ToneBadge>{t("files.notUsed")}</ToneBadge> : <Text size="small" className="text-ui-fg-muted">{t("files.notChecked")}</Text>
  return (
    <span className="flex min-w-0 flex-col">
      <UseLink use={names[0]} />
      {names.length > 1 ? (
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("files.more", { count: names.length - 1 })}
        </Text>
      ) : null}
    </span>
  )
}

function UseLink({ use }: { use: FileUse }) {
  if (!use.href) return <span className="txt-compact-small truncate text-ui-fg-base">{use.title}</span>
  return (
    <a href={`/app${use.href}`} onClick={(e) => e.stopPropagation()} className="txt-compact-small truncate text-ui-fg-interactive hover:text-ui-fg-interactive-hover">
      {use.title}
    </a>
  )
}

export function FilesSection({
  status,
  folder,
  onFolder,
  filter,
  onFilter,
  onDropFiles,
}: {
  status: StatusResponse
  folder: string
  onFolder: (path: string) => void
  filter: FilesFilter
  onFilter: (f: FilesFilter) => void
  onDropFiles: (files: File[]) => void
}) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  const [typed, setTyped] = useState("")
  const q = useDebouncedValue(typed.trim())
  const [sort, setSort] = useState<FileSort>("newest")
  const [offset, setOffset] = useState(0)
  const [opened, setOpened] = useState<FileDto | null>(null)
  const [over, setOver] = useState(false)
  useEffect(() => setOffset(0), [folder, filter, q, sort])
  const params: FilesParams = { folder, q, kind: kindOfFilter(filter), state: stateOfFilter(filter), sort, offset, limit: PAGE }
  const query = useBunnyFiles(params)
  const data = query.data
  const actions = useFileActions(status, () => setOpened(null))
  const narrowed = Boolean(q || filter)
  const toggle = (f: FilesFilter) => onFilter(filter === f ? "" : f)
  const totals = data?.totals
  const drag = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(false)
      onDropFiles(Array.from(e.dataTransfer.files))
    },
  }

  return (
    <div className="relative" {...drag}>
      <Section
        id="bunny-files"
        icon={<Folder />}
        title={t("files.title")}
        points={[
          { icon: <ArrowUpTray />, text: t("files.points.drop") },
          { icon: <Link />, text: t("files.points.usage") },
          { icon: <CursorArrowRays />, text: t("files.points.newest") },
        ]}
        actions={
          <>
            <SearchInput value={typed} onChange={setTyped} placeholder={t("files.search")} />
            <Select size="small" value={sort} onValueChange={(v) => setSort(v as FileSort)}>
              <Select.Trigger aria-label={t("files.sort.label")} className="w-36">
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                {(["newest", "largest", "name"] as const).map((s) => (
                  <Select.Item key={s} value={s}>
                    {t(`files.sort.${s}`)}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </>
        }
      >
        <FilterBar>
          <FilterButton icon={<ListBullet />} label={t("files.filter.all")} count={totals?.files} active={!filter} onClick={() => onFilter("")} />
          <FilterButton icon={<Photo />} label={t("files.filter.image")} count={totals?.images} active={filter === "image"} onClick={() => toggle("image")} />
          <FilterButton icon={<DocumentText />} label={t("files.filter.document")} count={totals?.documents} active={filter === "document"} onClick={() => toggle("document")} />
          <FilterDivider />
          <FilterButton icon={<SquareTwoStack />} label={t("files.filter.unused")} count={data?.usage.complete ? totals?.unused : null} active={filter === "unused"} onClick={() => toggle("unused")} />
          <FilterButton icon={<ExclamationCircle />} label={t("files.filter.heavy")} count={totals?.heavy} attention active={filter === "heavy"} onClick={() => toggle("heavy")} />
        </FilterBar>
        {folder || (data?.folders.length && !narrowed) ? <Folders data={data} folder={folder} onFolder={onFolder} showChildren={!narrowed} /> : null}
        <KitFetchingBar active={query.isFetching && Boolean(data)} />
        {data && (!data.usage.complete || !data.totals.complete) ? (
          <div className="px-6 py-4">
            <InlineTip variant="warning" label={t("files.title")}>
              {t(data.usage.complete ? "files.incomplete" : "files.usageIncomplete")}
            </InlineTip>
          </div>
        ) : null}
        {query.isError ? (
          <div className="px-6 py-4">
            <InlineTip variant="error" label={t("files.title")}>
              {t("error", { message: errorText(query.error, t) })}
            </InlineTip>
          </div>
        ) : !data ? (
          <KitLoading label={t("loading")} />
        ) : !data.files.length ? (
          <EmptyState icon={narrowed ? <Photo /> : <ArrowUpTray />} title={t(narrowed ? "files.emptyFilter" : "files.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>{t("files.col.file")}</Table.HeaderCell>
                  <Table.HeaderCell className="hidden md:table-cell">{t("files.col.uses")}</Table.HeaderCell>
                  <Table.HeaderCell className="hidden text-right sm:table-cell">{t("files.col.size")}</Table.HeaderCell>
                  <Table.HeaderCell className="hidden lg:table-cell">{t("files.col.changed")}</Table.HeaderCell>
                  <Table.HeaderCell>
                    <span className="sr-only">{t("files.col.actions")}</span>
                  </Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.files.map((f) => (
                  <Table.Row key={f.key} className="cursor-pointer" onClick={() => setOpened(f)}>
                    <Table.Cell className="w-full max-w-0 py-2">
                      <button type="button" onClick={() => setOpened(f)} className="flex w-full min-w-0 items-center gap-x-3 rounded-md text-left outline-none focus-visible:shadow-borders-focus">
                        <Thumb src={f.thumb} kind={f.kind} className="size-10" />
                        <span className="flex min-w-0 flex-col">
                          <span className="txt-compact-small-plus truncate text-ui-fg-base" title={f.name}>
                            {f.name}
                          </span>
                          <span className="txt-compact-xsmall truncate text-ui-fg-muted">
                            {f.folder !== data.folder ? <span>{f.folder}</span> : null}
                            <span className={clx("sm:hidden", f.folder !== data.folder && "before:content-[',_']")}>{bytes(f.size, locale)}</span>
                          </span>
                        </span>
                      </button>
                    </Table.Cell>
                    <Table.Cell className="hidden max-w-56 md:table-cell">
                      <Uses file={f} checked={data.usage.complete} />
                    </Table.Cell>
                    <Table.Cell className="hidden whitespace-nowrap text-right tabular-nums sm:table-cell">
                      <span className="inline-flex items-center gap-x-2">
                        {f.heavy ? <ToneBadge tone="orange">{t("files.heavy")}</ToneBadge> : null}
                        {bytes(f.size, locale)}
                      </span>
                    </Table.Cell>
                    <Table.Cell className="hidden whitespace-nowrap lg:table-cell">{day(f.changedAt, locale)}</Table.Cell>
                    <Table.Cell className="text-right">
                      <RowActions
                        actions={[
                          { key: "copy", label: t("actions.copy"), icon: <SquareTwoStack />, onClick: () => void actions.copy(f) },
                          { key: "open", label: t("actions.open"), icon: <ArrowUpRightOnBox />, href: f.open ?? undefined, external: true, hidden: !f.open },
                          { key: "delete", label: t("actions.delete"), icon: <Trash />, danger: true, hidden: !data.usage.complete || !actions.canDelete(f), onClick: () => void actions.remove(f) },
                        ]}
                      />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
        )}
        {data ? <Pages offset={data.offset} limit={data.limit} total={data.count} onChange={setOffset} /> : null}
      </Section>
      {over ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-ui-border-interactive bg-ui-bg-base opacity-95">
          <Text weight="plus">{folder ? t("files.drop", { folder }) : t("files.dropRoot")}</Text>
        </div>
      ) : null}
      <FileDrawer file={opened} status={status} actions={actions} onClose={() => setOpened(null)} />
    </div>
  )
}

/** The path to the open folder and the folders in it. */
export function Folders({ data, folder, onFolder, showChildren }: { data: FilesResponse | undefined; folder: string; onFolder: (path: string) => void; showChildren: boolean }) {
  const { t } = useTranslation("bunny")
  const parts = folder.split("/").filter(Boolean)
  return (
    <div className="flex flex-col gap-y-2.5 px-6 py-3">
      {parts.length ? (
        <nav aria-label={t("files.folder")} className="txt-compact-small flex flex-wrap items-center gap-x-1.5 text-ui-fg-subtle">
          <button type="button" className="hover:text-ui-fg-base" onClick={() => onFolder("")}>
            {t("files.root")}
          </button>
          {parts.map((name, i) => (
            <span key={i} className="flex items-center gap-x-1.5">
              <span aria-hidden>/</span>
              {i === parts.length - 1 ? (
                <span className="text-ui-fg-base">{name}</span>
              ) : (
                <button type="button" className="hover:text-ui-fg-base" onClick={() => onFolder(parts.slice(0, i + 1).join("/"))}>
                  {name}
                </button>
              )}
            </span>
          ))}
        </nav>
      ) : null}
      {showChildren && data?.folders.length ? (
        <div className="flex flex-wrap gap-2">
          {data.folders.map((f) => (
            <Button key={f.path} size="small" variant="secondary" onClick={() => onFolder(f.path)} className="gap-x-1.5">
              <Folder className="text-ui-fg-muted" />
              {f.name}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function FileDrawer({ file, status, actions, onClose }: { file: FileDto | null; status: StatusResponse; actions: ReturnType<typeof useFileActions>; onClose: () => void }) {
  const { t } = useTranslation("bunny")
  const locale = useLocale()
  /* The last file stays while the drawer slides away. */
  const [shown, setShown] = useState<FileDto | null>(file)
  useEffect(() => {
    if (file) setShown(file)
  }, [file])
  const f = file ?? shown
  const line = (label: string, value: string) => (
    <div className="grid grid-cols-[110px_1fr] gap-2">
      <Text size="small" className="text-ui-fg-subtle">
        {label}
      </Text>
      <Text size="small" className="break-words">
        {value}
      </Text>
    </div>
  )
  return (
    <Drawer open={Boolean(file)} onOpenChange={(open) => (open ? undefined : onClose())}>
      <Drawer.Content>
        {f ? (
          <>
            <Drawer.Header>
              <Drawer.Title className="break-all">{f.name}</Drawer.Title>
              <Drawer.Description className="sr-only">{t("actions.details")}</Drawer.Description>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-y-5 overflow-y-auto">
              {f.kind === "image" ? <Thumb src={f.thumb} kind={f.kind} label={f.name} className="h-56 w-full [&_img]:object-contain" /> : null}
              <div className="flex flex-col gap-y-2">
                {line(t("detail.folder"), f.folder || t("files.root"))}
                {line(t("detail.size"), bytes(f.size, locale))}
                {f.changedAt ? line(t("detail.changed"), day(f.changedAt, locale)) : null}
                {line(t("detail.address"), f.url)}
              </div>
              {status.mode === "demo" ? (
                <Text size="small" className="text-ui-fg-muted">
                  {t("detail.demo")}
                </Text>
              ) : null}
              <div className="flex flex-col gap-y-2">
                <Text size="small" weight="plus">
                  {t("detail.uses")}
                </Text>
                {f.uses.length ? (
                  f.uses.map((u, i) => (
                    <div key={i} className="flex min-w-0 items-center justify-between gap-x-3">
                      <UseLink use={u} />
                      <Text size="xsmall" className="shrink-0 text-ui-fg-muted">
                        {t(`detail.kind.${u.kind}`)}, {t(`detail.place.${u.place}`)}
                      </Text>
                    </div>
                  ))
                ) : (
                  <Text size="small" className="text-ui-fg-subtle">
                    {t("detail.none")}
                  </Text>
                )}
              </div>
              {!f.own && status.options.deleteOnlyOwn ? (
                <Text size="small" className="text-ui-fg-muted">
                  {t("detail.foreign")}
                </Text>
              ) : null}
            </Drawer.Body>
            <Drawer.Footer className="flex-wrap">
              {status.options.apiKey || status.mode === "demo" ? (
                <Button size="small" variant="secondary" isLoading={actions.busy === "purge"} onClick={() => void actions.purge(f)}>
                  {t("actions.purge")}
                </Button>
              ) : null}
              {actions.canDelete(f) ? (
                <Button size="small" variant="danger" isLoading={actions.busy === "delete"} onClick={() => void actions.remove(f)}>
                  {t("actions.delete")}
                </Button>
              ) : null}
              <Button size="small" onClick={() => void actions.copy(f)}>
                {t("actions.copy")}
              </Button>
            </Drawer.Footer>
          </>
        ) : null}
      </Drawer.Content>
    </Drawer>
  )
}
