const assert = require("node:assert/strict")
const { test } = require("node:test")
const { createElement } = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const load = require("jiti")(__filename)
const { applyMarkdownAction, remarkRequestEmphasis } = load("../src/lib/requestMarkdown")
const { buildRequestPrintHtml } = load("../src/lib/requestPrint")

async function renderMarkdown(text) {
  const { default: Markdown } = await import("react-markdown")
  return renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkRequestEmphasis] }, text))
}

test("the toolbar formats bold, italic, and links without moving selected spaces into the markers", async () => {
  const text = "Please mention [Private Free Zone] on the documents"
  const start = text.indexOf(" [")
  const end = text.indexOf(" on") + 1
  const bold = applyMarkdownAction(text, start, end, "bold")
  const italic = applyMarkdownAction(text, start, end, "italic")
  assert.match(await renderMarkdown(bold.value), /mention <strong>\[Private Free Zone\]<\/strong> on/)
  assert.match(await renderMarkdown(italic.value), /mention <em>\[Private Free Zone\]<\/em> on/)
  const link = applyMarkdownAction("See the guide here.", 7, 13, "link")
  assert.equal(link.value.slice(link.selectionStart, link.selectionEnd), "url")
  assert.match(await renderMarkdown(link.value.replace("(url)", "(https://example.com/guide)")), /the <a href="https:\/\/example.com\/guide">guide<\/a> here/)
})

test("headings, lists, and dividers render as blocks between paragraphs", async () => {
  const input = "Before First\nSecond after"
  const start = input.indexOf("First")
  const end = input.indexOf(" after")
  const cases = [
    ["heading", /<h2>First<\/h2>\s*<h2>Second<\/h2>/],
    ["bullets", /<ul>\s*<li>First<\/li>\s*<li>Second<\/li>\s*<\/ul>/],
    ["numbered", /<ol>\s*<li>First<\/li>\s*<li>Second<\/li>\s*<\/ol>/],
    ["divider", /<p>Before<\/p>\s*<hr\/>/],
  ]
  for (const [action, expected] of cases) {
    assert.match(await renderMarkdown(applyMarkdownAction(input, start, end, action).value), expected)
  }
})

test("existing request descriptions render legacy emphasis without changing code or escaped text", async () => {
  const source = "Please mention** [Private Free Zone]** and _ use the correct form _."
  const descriptionHtml = await renderMarkdown(source)
  assert.match(descriptionHtml, /mention <strong>\[Private Free Zone\]<\/strong> and +<em>use the correct form<\/em> \./)
  assert.match(await renderMarkdown("`** literal **`"), /<code>\*\* literal \*\*<\/code>/)
  assert.match(await renderMarkdown("\\** literal **"), /<p>\*\* literal \*\*<\/p>/)
  const print = buildRequestPrintHtml({
    id: "REQ-42", module: "shipping", status: "new", title: "Shipping request",
    description: source, payload: { description: source }, createdAt: "", updatedAt: "",
  }, {
    origin: "https://portal.example.com", statusLabel: "New", includeSignatures: false, includeAttachments: false,
    attachmentHtml: "", descriptionHtml,
  })
  assert.match(print, /<strong>\[Private Free Zone\]<\/strong>/)
  assert.doesNotMatch(print, /mention\*\*/)
})
