import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const [html, css, license, dependencies, bundle] = await Promise.all([
  read('src/index.html'),
  read('src/style.css'),
  read('LICENSE'),
  read('THIRD_PARTY_NOTICES.txt'),
  build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    alias: { '@kestrel/app': './browser-scene.js' },
    format: 'esm',
    target: 'es2022',
    bundle: true,
    minify: true,
    write: false,
    legalComments: 'inline',
  }),
])

// The page must also work offline, inside an iframe and under a subdirectory.
const js = bundle.outputFiles[0].text
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw Error('Unexpected HTML end tag')
const page = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Aetherfall</title>
<link rel="icon" href="data:,">
<!--
${license}
${dependencies}
-->
<style>${css}</style>
</head><body>
${html}
<script type="module">${js}</script>
</body></html>
`
await mkdir(new URL('dist/', import.meta.url), { recursive: true })
await writeFile(new URL('dist/index.html', import.meta.url), page)
console.log('Built dist/index.html (' + Buffer.byteLength(page) + ' bytes)')
