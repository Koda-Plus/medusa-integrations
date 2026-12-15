import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { WriterKey } from "../../modules/empik/lib/constants"
import type { CatalogRunResult, ConnectionResponse, OffersResponse, OrderRunResult, OrdersResponse, StatusResponse, WritersResponse } from "../../modules/empik/lib/contract"
import { backendUrl, kitFetch, kitRequestInit } from "./empik-kit"

/** The admin API of the plugin, with the dashboard's own auth (kit). */
export const empikFetch = kitFetch

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export type ListQuery = { filter: string; q: string; limit: number; offset: number }
/** What a person may decide about one Empik order (the `decision` route). */
export type OrderAction = "retry" | "ignore" | "accept" | "resume"

export const empikKeys = {
  all: ["empik"] as const,
  status: ["empik", "status"] as const,
  connection: ["empik", "connection"] as const,
  offers: (q: ListQuery) => ["empik", "offers", q] as const,
  product: (id: string) => ["empik", "product", id] as const,
  orders: (q: ListQuery) => ["empik", "orders", q] as const,
  medusaOrder: (id: string) => ["empik", "medusa-order", id] as const,
}

function listParams(q: ListQuery, views: Record<string, [string, string]>): string {
  const params = new URLSearchParams({ limit: String(q.limit), offset: String(q.offset) })
  if (q.filter) params.set(...(views[q.filter] ?? (["state", q.filter] as [string, string])))
  if (q.q) params.set("q", q.q)
  return params.toString()
}

export function useEmpikStatus() {
  return useQuery<StatusResponse>({
    queryKey: empikKeys.status,
    queryFn: () => empikFetch<StatusResponse>("/admin/empik"),
    refetchInterval: 30_000,
    staleTime: 15_000,
  })
}

/** The key check: only on demand (a click), never on a timer, so the page never spends the Empik rate limit. */
export function useEmpikConnection() {
  return useQuery<ConnectionResponse>({
    queryKey: empikKeys.connection,
    queryFn: () => empikFetch<ConnectionResponse>("/admin/empik/connection"),
    enabled: false,
    staleTime: Infinity,
    retry: false,
  })
}

/** `filter`: an offer state, or `no_card` for the variants without an Empik product card. */
export function useEmpikOffers(q: ListQuery) {
  return useQuery<OffersResponse>({
    queryKey: empikKeys.offers(q),
    queryFn: () => empikFetch<OffersResponse>(`/admin/empik/offers?${listParams(q, { no_card: ["card", "missing"] })}`),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
}

/** The variants of one Medusa product as Empik offers (the product widget). */
export function useProductEmpik(productId: string) {
  return useQuery<OffersResponse>({
    queryKey: empikKeys.product(productId),
    queryFn: () => empikFetch<OffersResponse>(`/admin/empik/offers/${encodeURIComponent(productId)}`),
    staleTime: 15_000,
  })
}

/** The variants without an Empik product card, saved as a CSV file. */
export async function downloadMissingCards(): Promise<void> {
  const res = await fetch(`${backendUrl()}/admin/empik/missing-cards`, kitRequestInit())
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement("a")
  a.href = url
  a.download = "empik-missing-cards.csv"
  a.click()
  URL.revokeObjectURL(url)
}

export function useSyncCatalog() {
  const qc = useQueryClient()
  return useMutation<CatalogRunResult, unknown, void>({
    mutationFn: () => empikFetch<CatalogRunResult>("/admin/empik/offers/sync", { method: "POST" }),
    onSettled: () => qc.invalidateQueries({ queryKey: empikKeys.all }),
  })
}

export function useSetWriter() {
  const qc = useQueryClient()
  return useMutation<WritersResponse, unknown, { key: WriterKey; armed: boolean }>({
    mutationFn: (body) => empikFetch<WritersResponse>("/admin/empik/writers", { method: "POST", body }),
    onSettled: () => qc.invalidateQueries({ queryKey: empikKeys.all }),
  })
}

/** `filter`: an order state, `waiting` (a person has to decide) or `returns` (an open return). */
export function useEmpikOrders(q: ListQuery) {
  return useQuery<OrdersResponse>({
    queryKey: empikKeys.orders(q),
    queryFn: () => empikFetch<OrdersResponse>(`/admin/empik/orders?${listParams(q, { waiting: ["view", "waiting"], returns: ["view", "returns"] })}`),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
}

/** The Empik order behind a Medusa order (the order widget); empty for any other order. */
export function useMedusaOrderEmpik(orderId: string, enabled: boolean) {
  return useQuery<OrdersResponse>({
    enabled,
    queryKey: empikKeys.medusaOrder(orderId),
    queryFn: () => empikFetch<OrdersResponse>(`/admin/empik/orders?q=${encodeURIComponent(orderId)}&limit=1`),
    staleTime: 15_000,
  })
}

export function useSyncOrders() {
  const qc = useQueryClient()
  return useMutation<OrderRunResult, unknown, void>({
    mutationFn: () => empikFetch<OrderRunResult>("/admin/empik/orders/sync", { method: "POST" }),
    onSettled: () => qc.invalidateQueries({ queryKey: empikKeys.all }),
  })
}

export function useOrderDecision() {
  const qc = useQueryClient()
  return useMutation<{ ok: boolean }, unknown, { id: string; action: OrderAction }>({
    mutationFn: ({ id, action }) => empikFetch<{ ok: boolean }>(`/admin/empik/orders/${encodeURIComponent(id)}/decision`, { method: "POST", body: { action } }),
    onSettled: () => qc.invalidateQueries({ queryKey: empikKeys.all }),
  })
}

/** The base64 of a file, without the `data:` prefix. */
function base64Of(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "")
    reader.onerror = () => reject(reader.error ?? new Error("The file could not be read"))
    reader.readAsDataURL(file)
  })
}

export function useSendInvoice() {
  const qc = useQueryClient()
  return useMutation<{ fileName: string; already: boolean }, unknown, { id: string; file: File }>({
    mutationFn: async ({ id, file }) => empikFetch<{ fileName: string; already: boolean }>(`/admin/empik/orders/${encodeURIComponent(id)}/invoice`, { method: "POST", body: { file_name: file.name, pdf: await base64Of(file) } }),
    onSettled: () => qc.invalidateQueries({ queryKey: empikKeys.all }),
  })
}
