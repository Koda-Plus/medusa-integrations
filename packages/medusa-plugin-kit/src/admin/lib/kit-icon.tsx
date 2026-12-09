/**
 * The Kit "K" in near black on Kit blue. Since 8 December 2026 the panel shows
 * the tile Koda Plus draws for the plugin itself, in place of the favicon of
 * kit.com. The plugin ships no raster files: the icon rides as a data URI, and
 * the radius (40 of 192, as on the other Koda Plus tiles) is a percentage, so
 * it holds at every size.
 *
 * Kit and the Kit logo are trademarks of their owner, used here only to
 * identify the newsletter service this integration connects to.
 */
const KIT_MARK =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAABYlAAAWJQFJUiTwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAOdEVYdFNvZnR3YXJlAEZpZ21hnrGWYwAAAshJREFUeAHtmz9oE1Ecx79JWtLEmlI7KDZSBF06dFVxURBFZ8HFSe2oIA6OipuDVOdgJxdRB5cWu+gi6qhiBxUVTPyDnLFRk7aJqb9foKUtpfnd/dL33l3vsyVckvvcu/d+f94lceThwgI2EUlsMmLhqBMLR51YOOp0SQ76+2oK/2oVBCGVyWHLyFF0iiadR7NaQf1ncem97oE8urblRZ8XCZcKo9AwdHkS6fww/NLwivj9+hHmi9OYK01jnl4317jwfftOYvvpG6LvFAlrafq4O/jY8pPbqLy4j7pXRKcxIixhUbT8eNzXBfKLE8K1d8/x7c6lFfNyo7AuzKP648E1mMKqsDc5Bm/iJkxiLQ5zqDMty1gR5rn6leasDawIfyfZjVyJ18O4MMfXKq3KtjAu7E2MwSZGhVvZk4FYux6Ghe/BNsaEeWRtzt1FjAn/oozKBYwJ/3k5BRcwklpyPS2Juz1UM+88V4Bfktmc+Fin6uFZKvQ/XT+O7N796KUuSe/IMSQzchkJCclWy9vzQ7AFdzMGTlwUt3Da4XwTb4Zi94crB1uVVScITdeSK6uPJN5QJi6hatNyLP9865RKOnR9aa10KBvxLP1FGOpWE9qdBw5hQSovI3F414W7rUb8HJ3kbOkNpZnjHek5l+l7OFZnKG5LMTbCnEDwifUfOovdV59iB+0U8BaJFr/hytotnaOEIk8jr5XmCqzmowqzOoe7KXtiaW366GeUrS9aLN1/+Aw08AImXbGdWKV5XmtGmWVnhN0UJ4RZVjvK0nnsTBzO7jkADdWwCXPI0t7WDUFsdyrT6gnwlMByqu+ftT3GKeG0Upgfi2iHU8LargY/7NIOp4RTmT5okOxqOCa8FRrqYVu0ksoRFv0GIkTobmk/DfWgiBoAg6OFwI8eMtICPT04rPqtlCBxScT/eYg4sXDUiYWjTiwcdf4DmD0LU/nLaucAAAAASUVORK5CYII="

export function KitIcon({ width = 20, height = 20, className }: { width?: number; height?: number; className?: string }) {
  return <img src={KIT_MARK} alt="" width={width} height={height} className={className} style={{ borderRadius: "20.8%" }} aria-hidden />
}
