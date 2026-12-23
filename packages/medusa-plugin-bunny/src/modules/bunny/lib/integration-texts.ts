import { STATE_TEXTS } from "./kit-contract"

/**
 * The words of the koda.integration/1 answers: the manifest problems, the
 * photo line of a product and the board counters. In the `integration`
 * subtree of the admin dictionaries. Plain text here: the Polish dictionary
 * goes through typeset() as a whole.
 */

export const integrationEn = {
  ...STATE_TEXTS.en,
  attention: {
    photos_missing: "Products with a photo that is gone from Bunny",
    photos_heavy: "Heavy product photos on Bunny",
    photos_outside: "Products with photos outside Bunny",
  },
  problem: {
    not_configured: "Bunny is not connected: no storage zone, password or CDN address",
    demo: "Demo mode: sample files, nothing is sent to Bunny",
    provider: "Medusa still uploads new photos elsewhere: the file provider is not registered",
  },
  product: {
    ok: "All photos on Bunny",
    none: "No photos",
    left: "Photos stay on their own host",
    missing_one: "{{count}} photo is gone from Bunny",
    missing_few: "{{count}} photos are gone from Bunny",
    missing_many: "{{count}} photos are gone from Bunny",
    missing_other: "{{count}} photos are gone from Bunny",
    heavy_one: "{{count}} heavy photo",
    heavy_few: "{{count}} heavy photos",
    heavy_many: "{{count}} heavy photos",
    heavy_other: "{{count}} heavy photos",
    outside_one: "{{count}} photo outside Bunny",
    outside_few: "{{count}} photos outside Bunny",
    outside_many: "{{count}} photos outside Bunny",
    outside_other: "{{count}} photos outside Bunny",
    photos_one: "{{count}} photo",
    photos_few: "{{count}} photos",
    photos_many: "{{count}} photos",
    photos_other: "{{count}} photos",
  },
}

export const integrationPl = {
  ...STATE_TEXTS.pl,
  attention: {
    photos_missing: "Produkty ze zdjęciem, którego nie ma już na Bunny",
    photos_heavy: "Ciężkie zdjęcia produktów na Bunny",
    photos_outside: "Produkty ze zdjęciami poza Bunny",
  },
  problem: {
    not_configured: "Bunny nie jest podłączone: brakuje strefy, hasła albo adresu CDN",
    demo: "Tryb demo: przykładowe pliki, nic nie idzie do Bunny",
    provider: "Medusa dalej wgrywa nowe zdjęcia gdzie indziej: dostawca plików nie jest włączony",
  },
  product: {
    ok: "Wszystkie zdjęcia na Bunny",
    none: "Bez zdjęć",
    left: "Zdjęcia zostają na swoim serwerze",
    missing_one: "{{count}} zdjęcia nie ma już na Bunny",
    missing_few: "{{count}} zdjęć nie ma już na Bunny",
    missing_many: "{{count}} zdjęć nie ma już na Bunny",
    missing_other: "{{count}} zdjęcia nie ma już na Bunny",
    heavy_one: "{{count}} ciężkie zdjęcie",
    heavy_few: "{{count}} ciężkie zdjęcia",
    heavy_many: "{{count}} ciężkich zdjęć",
    heavy_other: "{{count}} ciężkiego zdjęcia",
    outside_one: "{{count}} zdjęcie poza Bunny",
    outside_few: "{{count}} zdjęcia poza Bunny",
    outside_many: "{{count}} zdjęć poza Bunny",
    outside_other: "{{count}} zdjęcia poza Bunny",
    photos_one: "{{count}} zdjęcie",
    photos_few: "{{count}} zdjęcia",
    photos_many: "{{count}} zdjęć",
    photos_other: "{{count}} zdjęcia",
  },
}

const samePolishKeys: typeof integrationEn = integrationPl
void samePolishKeys
