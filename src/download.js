// ZIP is always a native link. The optional HTML path uses the same bytes
// and checks the unpacked file before offering a browser-local download.
const $ = (id) => document.getElementById(id)
const zip = $('zip'),
  pack = $('pack'),
  save = $('save'),
  progress = $('progress'),
  state = $('state'),
  lang = $('lang')
const root = document.documentElement
const labels = Array.from(document.querySelectorAll('[data-ar]'), (node) => [
  node,
  node.textContent,
])
let ar = false,
  message = 'idle'
try {
  ar = localStorage.getItem('shamal.options.language') === 'ar'
} catch {}
const messages = {
  idle: ['', ''],
  receiving: ['Downloading the game…', 'جارٍ تنزيل اللعبة…'],
  checking: ['Checking the HTML file…', 'جارٍ التحقق من ملف HTML…'],
  success: [
    'If the download didn’t start, tap Save HTML file.',
    'إذا لم يبدأ التنزيل، اضغط على حفظ ملف HTML.',
  ],
  retry: [
    'Couldn’t prepare the file. Retry or tap Download ZIP.',
    'تعذّر تجهيز الملف. حاول مجدداً أو اضغط على تنزيل ZIP.',
  ],
}
function status(key) {
  message = key
  state.textContent = messages[key][+ar]
}
function show() {
  root.lang = ar ? 'ar' : 'en'
  root.dir = ar ? 'rtl' : 'ltr'
  document.title = ar ? 'شمال · العب دون اتصال' : 'Shamal · Play offline'
  lang.textContent = ar ? 'English' : 'العربية'
  lang.lang = ar ? 'en' : 'ar'
  for (const [element, en] of labels)
    element.textContent = ar ? element.dataset.ar : en
  status(message)
}
show()
lang.hidden = false
lang.onclick = () => {
  ar = !ar
  show()
}
try {
  new DecompressionStream('deflate-raw')
  if (crypto.subtle && URL.createObjectURL) pack.hidden = false
} catch {}
async function fetchArchive() {
  const response = await fetch(zip.href)
  if (!response.ok) throw Error('Download failed')
  if (!response.body || typeof TransformStream === 'undefined')
    return response.blob()
  let received = 0,
    last = 0
  const transfer = new TransformStream({
    transform(chunk, controller) {
      received += chunk.length
      if (received - last >= 131072) {
        last = received
        progress.value = received
      }
      controller.enqueue(chunk)
    },
  })
  return new Response(response.body.pipeThrough(transfer)).blob()
}
pack.onclick = async () => {
  if (pack.disabled) return
  pack.disabled = true
  progress.value = 0
  progress.hidden = false
  status('receiving')
  try {
    const archive = await fetchArchive()
    if (archive.size !== progress.max) throw Error('Incomplete archive')
    progress.removeAttribute('value')
    status('checking')
    const data = archive
      .slice(ZIP_START, ZIP_END)
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'))
    const raw = await new Response(data).arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', raw)
    const hash = Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    if (hash !== '@@HASH@@') throw Error('Verification failed')
    save.href = URL.createObjectURL(
      new Blob([raw], { type: 'text/html;charset=utf-8' }),
    )
    pack.hidden = true
    save.hidden = false
    status('success')
    save.focus({ preventScroll: true })
    save.click()
  } catch {
    status('retry')
    pack.disabled = false
  } finally {
    progress.hidden = true
  }
}
