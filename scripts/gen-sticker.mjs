#!/usr/bin/env bun
// Generate sticker art with Gemini (gemini-nano-banana-3).
// Usage: GEMINI_API_KEY=… bun scripts/gen-sticker.mjs <out.png> "<prompt>" [ref.png …]
import { readFileSync, writeFileSync } from 'node:fs'

const [out, prompt, ...refs] = process.argv.slice(2)
const key = process.env.GEMINI_API_KEY
if (!out || !prompt || !key) {
  console.error('usage: GEMINI_API_KEY=… gen-sticker.mjs <out.png> "<prompt>" [ref.png…]')
  process.exit(1)
}

const STYLE = `Style: flat die-cut vinyl sticker illustration. Thick uniform dark plum outline (#23182f) around every shape,
a white die-cut border around the whole silhouette, then a hard offset drop shadow in #23182f down-right (no blur).
Flat pastel fills only: tangerine #ffa458, pink #ffadd0, sky #a8dcff, butter #ffe48a, lilac #cdb8ff, mint #86e3a8, cream #fffdf7.
No gradients, no texture, no text, no letters. Chunky, friendly, slightly kawaii proportions with simple dot eyes.
Isolated on a perfectly plain solid pure white (#ffffff) background, centered, generous padding.`

const parts = [{ text: `${prompt}\n\n${STYLE}` }]
for (const r of refs) parts.push({ inline_data: { mime_type: 'image/png', data: readFileSync(r).toString('base64') } })

const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent?key=${key}`,
  {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['IMAGE'] } }),
  },
)
const json = await res.json()
const img = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data)
if (!img) {
  console.error(JSON.stringify(json).slice(0, 800))
  process.exit(1)
}
writeFileSync(out, Buffer.from((img.inlineData ?? img.inline_data).data, 'base64'))
console.log('wrote', out)
