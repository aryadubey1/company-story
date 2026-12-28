// Text always goes in as text, never HTML, so a filing can't inject code.
// Keeps "2018-19" and "₹1.2 crore" from splitting across two lines.
const glue = (t) => String(t).replace(/(\d{4})-(\d{2})(?!\d)/g, '$1\u2060-\u2060$2').replace(/(₹[\d.,]+) (lakh|crore)/g, '$1\u00a0$2');

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== '').map((c) => (c instanceof Node ? c : glue(c))));
  return node;
}
