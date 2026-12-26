import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const source = process.argv[2]
if (!source) throw new Error('Pass the path to weather-ui-concept.html')
const html = await readFile(source, 'utf8')
const output = resolve('public/scenes')
await mkdir(output, { recursive: true })

const animationNames = [
  'sunRaySpin', 'sunRayGlow', 'sunHaloPulse', 'sunRingBreath', 'cloudDriftSlow',
  'cloudDriftMid', 'cloudDriftFast', 'mistFloat', 'windSweep', 'moteRise',
  'birdGlide', 'starTwinkle',
]
function keyframes(name) {
  const start = html.indexOf('@keyframes ' + name + ' {')
  if (start < 0) return ''
  let depth = 0
  for (let i = html.indexOf('{', start); i < html.length; i++) {
    if (html[i] === '{') depth++
    if (html[i] === '}' && --depth === 0) return html.slice(start, i + 1)
  }
  return ''
}
const rules = [...html.matchAll(/(?:^|\n)\s*(\.scene-(?:sun|cloud|night|storm)\s+\.[^{]+\{[^}]*\})/g)]
  .map(m => m[1]).join('\n')
const animatedStyle = rules + '\n' + animationNames.map(keyframes).join('\n') +
  '\n@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }'
const stillStyle = '.sun-rays { opacity: .35 }'
function scene(name) {
  const match = html.match(new RegExp('<svg class="scene scene-' + name + '"[\\s\\S]*?</svg>'))
  if (!match) throw new Error('Missing scene ' + name)
  let svg = match[0].replace('class="scene scene-' + name + '"', 'xmlns="http://www.w3.org/2000/svg" class="scene-' + name + '"')
  if (!svg.includes('id="cloudSoft"')) {
    svg = svg.replace('</defs>', '<filter id="cloudSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter></defs>')
  }
  return svg
}
async function save(name, svg) {
  const styled = svg.replace(/(<svg[^>]*>)/, '$1<style><![CDATA[' + animatedStyle + ']]></style>')
  const still = svg.replace(/<animate(?:Transform)?\b[^>]*?\/>/g, '')
    .replace(/(<svg[^>]*>)/, '$1<style><![CDATA[' + stillStyle + ']]></style>')
  await writeFile(resolve(output, name + '.svg'), styled)
  await writeFile(resolve(output, name + '-still.svg'), still)
}
const sun = scene('sun')
await save('sun', sun)
await save('partly', sun.replace('id="fewClouds" opacity="0"', 'id="fewClouds" opacity=".94"'))
for (const name of ['cloud', 'night', 'storm']) await save(name, scene(name))
const palettes = {
  dawn: ['#534A72', '#B67E86', '#FFD39A'],
  dusk: ['#34345F', '#A9637D', '#F9AA64'],
  hot: ['#1269A5', '#55A6CB', '#F6C77A'],
}
for (const [name, colors] of Object.entries(palettes)) {
  const svg = sun.replace('#193A68', colors[0]).replace('#4B7BA4', colors[1]).replace('#EEAA64', colors[2])
  await save(name, svg)
  await save(name + '-partly', svg.replace('id="fewClouds" opacity="0"', 'id="fewClouds" opacity=".94"'))
}
