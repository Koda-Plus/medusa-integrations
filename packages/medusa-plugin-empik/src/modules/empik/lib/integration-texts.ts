import { STATE_TEXTS } from "./kit-contract"

/**
 * The words of the koda.integration/1 answers (one line per Empik order and
 * per product, the channel and listing facts, the board counters), in the
 * `integration` subtree of the admin dictionaries. The server uses them for
 * the fallback sentence; `en.ts` and `pl.ts` mount them as `integration`.
 *
 * Plain text here: the Polish dictionary goes through typeset() as a whole.
 */

export const integrationEn = {
  ...STATE_TEXTS.en,
  order: {
    importHeld: "Empik import waits for a person",
    importRetrying: "Empik import failed, retrying",
    importing: "Importing from Empik",
    writeAttention: "Empik needs a person for this order",
    writeFailed: "Empik keeps refusing the shipment or cancellation",
    canceledAtEmpik: "Cancelled on Empik",
    cancelSent: "Cancellation sent to Empik",
    cancelQueued: "Cancellation waits to go to Empik",
    sent: "Empik knows it was sent",
    shipmentQueued: "Shipment waits to go to Empik",
    imported: "Imported from Empik",
    notArmed: "Empik hears about it once a person arms the order status writer",
    lastError: "The last write to Empik failed, it will be retried",
    demo: "Sample data of the demo mode",
  },
  product: {
    errors_one: "{{count}} variant cannot go to Empik",
    errors_other: "{{count}} variants cannot go to Empik",
    pending_one: "{{count}} variant waits to go to Empik",
    pending_other: "{{count}} variants wait to go to Empik",
    inactive: "Not offered on Empik",
    onEmpik: "On Empik",
  },
  fact: {
    channel: "Empik {{number}}",
    listing: "Empik: {{done}} of {{total}}",
  },
  attention: {
    imports_held: "Empik orders that wait for a person",
    writes_attention: "Empik status writes that need a person",
    acceptance_waiting: "Empik orders waiting for your decision",
    returns_open: "Open returns of Empik orders",
    offer_errors: "Variants kept off Empik by an error",
    writers_tripped: "Empik writers stopped after failures",
  },
  problem: {
    demo: "Demo mode: sample data, nothing goes to Empik",
    no_api_key: "No Empik API key: no offers and no orders",
    environment: "The Empik environment option is neither production nor staging",
    writer_tripped: "An Empik writer stopped after repeated failures",
  },
}

export const integrationPl = {
  ...STATE_TEXTS.pl,
  order: {
    importHeld: "Import z Empiku czeka na człowieka",
    importRetrying: "Import z Empiku nie wyszedł, ponawiam",
    importing: "Importuję z Empiku",
    writeAttention: "Empik wymaga uwagi przy tym zamówieniu",
    writeFailed: "Empik stale odrzuca wysyłkę lub anulowanie",
    canceledAtEmpik: "Anulowane w Empiku",
    cancelSent: "Anulowanie wysłane do Empiku",
    cancelQueued: "Anulowanie czeka na wysyłkę do Empiku",
    sent: "Empik wie o wysyłce",
    shipmentQueued: "Wysyłka czeka na zgłoszenie do Empiku",
    imported: "Zaimportowane z Empiku",
    notArmed: "Empik dowie się o tym, gdy ktoś uzbroi zapis statusu zamówień",
    lastError: "Ostatni zapis do Empiku nie wyszedł, zostanie ponowiony",
    demo: "Przykładowe dane trybu demo",
  },
  product: {
    errors_one: "{{count}} wariant nie może trafić do Empiku",
    errors_few: "{{count}} warianty nie mogą trafić do Empiku",
    errors_many: "{{count}} wariantów nie może trafić do Empiku",
    errors_other: "{{count}} wariantu nie może trafić do Empiku",
    pending_one: "{{count}} wariant czeka na wysyłkę do Empiku",
    pending_few: "{{count}} warianty czekają na wysyłkę do Empiku",
    pending_many: "{{count}} wariantów czeka na wysyłkę do Empiku",
    pending_other: "{{count}} wariantu czeka na wysyłkę do Empiku",
    inactive: "Nieoferowany w Empiku",
    onEmpik: "W Empiku",
  },
  fact: {
    channel: "Empik {{number}}",
    listing: "Empik: {{done}} z {{total}}",
  },
  attention: {
    imports_held: "Zamówienia z Empiku czekające na człowieka",
    writes_attention: "Zapisy statusu do Empiku wymagające uwagi",
    acceptance_waiting: "Zamówienia z Empiku czekające na Twoją decyzję",
    returns_open: "Otwarte zwroty zamówień z Empiku",
    offer_errors: "Warianty zatrzymane przed Empikiem przez błąd",
    writers_tripped: "Zapisy do Empiku zatrzymane po błędach",
  },
  problem: {
    demo: "Tryb demo: przykładowe dane, nic nie idzie do Empiku",
    no_api_key: "Brak klucza API Empik: bez ofert i zamówień",
    environment: "Opcja environment wtyczki Empik to ani production, ani staging",
    writer_tripped: "Zapis do Empiku zatrzymał się po powtarzających się błędach",
  },
}

/* Polish has more plural forms than English; every English key must exist in Polish. */
const samePolishKeys: typeof integrationEn = integrationPl
void samePolishKeys
