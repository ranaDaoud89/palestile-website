/**
 * JSON for an inline <script type="application/json"> (set:html). JSON.stringify leaves `<`, so a
 * value like `</script><script>…` or `<!--` would end the script element; U+2028/U+2029 are
 * escaped too. The result still parses to the same value with JSON.parse.
 */
const UNSAFE = new RegExp('[<' + String.fromCharCode(0x2028, 0x2029) + ']', 'g');

export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(UNSAFE, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
