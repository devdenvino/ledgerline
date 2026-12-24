// Fails when a file that will be published or served holds a secret or an internal name.
// Generic secret shapes are built in. Names that must stay out (company, hosts, realm) are not
// written here, because this repo is public: pass them as a regex in the SCAN_DENY variable.
//   SCAN_DENY='acme|corp\.example' node scripts/scan.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOTS = ['src', 'scripts', 'README.md', 'package.json', 'dist']
const SECRET = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bnpm_[A-Za-z0-9]{30,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\b(?:password|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"\s]{12,}['"]/i,
]
const deny = process.env.SCAN_DENY ? new RegExp(process.env.SCAN_DENY, 'i') : undefined

const files = []
const walk = (p) => {
  let st
  try { st = statSync(p) } catch { return }
  if (st.isDirectory()) readdirSync(p).forEach((n) => n !== 'node_modules' && walk(join(p, n)))
  else if (st.size < 5_000_000) files.push(p)
}
ROOTS.forEach(walk)

const hits = []
for (const f of files) {
  const text = readFileSync(f, 'utf8')
  text.split(/\r?\n/).forEach((line, i) => {
    for (const re of SECRET) if (re.test(line)) hits.push(`${f}:${i + 1} looks like a secret`)
    if (deny?.test(line)) hits.push(`${f}:${i + 1} matches SCAN_DENY`)
  })
}
if (hits.length) {
  console.error(hits.join('\n'))
  process.exit(1)
}
console.log(`scan ok (${files.length} files${deny ? '' : ', SCAN_DENY not set'})`)
