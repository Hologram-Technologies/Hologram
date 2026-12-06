const source = document.getElementById('source')
const preview = document.getElementById('preview')
const status = document.getElementById('status')

// Enough Markdown for an editor's preview: headings, emphasis, code, lists, paragraphs. Text is escaped first.
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inline = (s) => escape(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')
function render (text) {
  const out = []
  let list = false
  for (const line of text.split('\n')) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    const item = /^[-*]\s+(.*)$/.exec(line)
    if (!item && list) { out.push('</ul>'); list = false }
    if (heading) out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`)
    else if (item) { if (!list) { out.push('<ul>'); list = true } out.push(`<li>${inline(item[1])}</li>`) }
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`)
  }
  if (list) out.push('</ul>')
  preview.innerHTML = out.join('\n')
}

source.addEventListener('input', () => render(source.value))
document.getElementById('open').addEventListener('click', async () => {
  const file = await window.editor.open()
  if (!file) return
  source.value = file.text
  render(file.text)
  status.textContent = `Opened ${file.path}`
})
document.getElementById('save').addEventListener('click', () => window.editor.save(source.value))
document.getElementById('save-as').addEventListener('click', () => window.editor.saveAs(source.value))
window.editor.onSaved((path) => { status.textContent = `Saved ${path}` })
