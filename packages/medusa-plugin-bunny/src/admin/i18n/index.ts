import en from "./en"
import pl from "./pl"

/**
 * Admin translations of the plugin, in their own `bunny` namespace so they
 * never collide with the dashboard or other plugins. Medusa 2.12+ merges
 * them into the admin i18n; components read them with `useTranslation("bunny")`.
 */
export default {
  en: { bunny: en },
  pl: { bunny: pl },
}
