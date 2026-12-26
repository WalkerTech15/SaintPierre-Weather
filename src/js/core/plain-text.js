/* Extract display text from tag-like metadata without interpreting it as HTML.
   Complete bracketed spans and stray brackets are discarded. Keep escaping
   at HTML interpolation sites; this helper is for plain text, not sanitizing
   arbitrary HTML for insertion into the DOM. */
export function stripMarkup(value) {
  const segments = String(value ?? "").split(">");
  const tail = segments.pop();
  return segments.map((segment) => segment.split("<", 1)[0]).join("") + tail.split("<").join("");
}
