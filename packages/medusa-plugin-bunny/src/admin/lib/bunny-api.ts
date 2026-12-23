import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { FileSort, FileState, FilesResponse, MoveResponse, OverviewResponse, PhotosFilter, ProductPhotosDto, ProductsResponse, StatusResponse, UploadResponse } from "../../modules/bunny/lib/contract"
import type { FileKind } from "../../modules/bunny/lib/names"
import { KitRequestError, authHeaders, backendUrl, kitFetch } from "./bunny-kit"

const KEY = ["bunny"] as const
const quiet = { refetchOnWindowFocus: false, refetchOnReconnect: false, retry: 0, staleTime: 30_000 } as const

export interface FilesParams {
  folder: string
  q: string
  kind: FileKind | ""
  state: FileState | ""
  sort: FileSort
  offset: number
  limit?: number
}

function search(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && v !== 0) q.set(k, String(v))
  const text = q.toString()
  return text ? `?${text}` : ""
}

export const useBunnyStatus = () => useQuery<StatusResponse>({ queryKey: [...KEY, "status"], queryFn: () => kitFetch("/admin/bunny"), ...quiet })

export const useBunnyOverview = (enabled: boolean) => useQuery<OverviewResponse>({ queryKey: [...KEY, "overview"], queryFn: () => kitFetch("/admin/bunny/overview"), enabled, ...quiet })

export const useBunnyFiles = (params: FilesParams, enabled = true) =>
  useQuery<FilesResponse>({ queryKey: [...KEY, "files", params], queryFn: () => kitFetch(`/admin/bunny/files${search({ ...params })}`), enabled, placeholderData: keepPreviousData, ...quiet })

export const useBunnyProducts = (state: PhotosFilter | null, offset: number, limit: number) =>
  useQuery<ProductsResponse>({ queryKey: [...KEY, "products", state, offset, limit], queryFn: () => kitFetch(`/admin/bunny/products${search({ state: state ?? "outside", offset, limit })}`), enabled: Boolean(state), placeholderData: keepPreviousData, ...quiet })

export const useBunnyProduct = (id: string | null | undefined, enabled = true) =>
  useQuery<ProductPhotosDto>({ queryKey: [...KEY, "product", id], queryFn: () => kitFetch(`/admin/bunny/products/${encodeURIComponent(id ?? "")}`), enabled: Boolean(id) && enabled, ...quiet })

/** Everything of this page again, and the product itself when its photos changed. */
export function useBunnyRefresh() {
  const client = useQueryClient()
  return async (productId?: string) => {
    await Promise.all([client.invalidateQueries({ queryKey: KEY }), ...(productId ? [client.invalidateQueries({ queryKey: ["products"] })] : [])])
  }
}

/** "Refresh": the server reads Bunny and the products again instead of answering from its cache. */
export function useBunnyReload() {
  const refresh = useBunnyRefresh()
  return useMutation<OverviewResponse, Error, void>({ mutationFn: () => kitFetch("/admin/bunny/overview?fresh=1"), onSuccess: () => refresh() })
}

/** The file is the body of the request, no form: a video is not turned into base64. */
export async function uploadFile(folder: string, file: File): Promise<UploadResponse> {
  const res = await fetch(`${backendUrl()}/admin/bunny/files${search({ folder, name: file.name, type: file.type })}`, {
    method: "PUT",
    credentials: "include",
    headers: { Accept: "application/json", "Content-Type": "application/octet-stream", "x-koda-request": "1", ...authHeaders() },
    body: file,
  })
  const json = (await res.json().catch(() => null)) as (UploadResponse & { message?: string; code?: string }) | null
  if (!res.ok || !json) throw new KitRequestError(res.status, json?.message ?? `HTTP ${res.status}`, json?.code ?? null, json)
  return json
}

export const deleteFile = (key: string): Promise<{ deleted: boolean; purged: boolean }> => kitFetch(`/admin/bunny/files${search({ key })}`, { method: "DELETE" })
export const purgeCache = (target: { key?: string; folder?: string }): Promise<{ url: string; demo: boolean }> => kitFetch("/admin/bunny/purge", { method: "POST", body: target })
export const moveProduct = (id: string): Promise<MoveResponse> => kitFetch(`/admin/bunny/products/${encodeURIComponent(id)}/move`, { method: "POST" })
export const addToProduct = (id: string, keys: string[]): Promise<{ product: ProductPhotosDto; added: number; demo: boolean }> => kitFetch(`/admin/bunny/products/${encodeURIComponent(id)}/images`, { method: "POST", body: { keys } })

/** The translator of the page: only what a sentence for an error needs from it. */
type T = (key: string, options: Record<string, unknown> & { defaultValue: string }) => string

/** The server names the reason with a code; the sentence is in the dictionary. */
export function errorText(err: unknown, t: T): string {
  if (err instanceof KitRequestError && err.code) {
    const params = (err.body as { params?: Record<string, unknown> } | null)?.params ?? {}
    const text = t(`errors.${err.code}`, { ...params, defaultValue: "" })
    if (text) return text
  }
  return err instanceof Error ? err.message : String(err)
}
