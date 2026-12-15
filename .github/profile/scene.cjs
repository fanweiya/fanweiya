const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { GifReader } = require('omggif')

const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
const colors = [0x323956, 0xc85245, 0xff8e43, 0xffcf67, 0xfffee2]
const fields = ['ai', 'agents', 'software', 'devices', 'creative', 'infra']
// Eight sky bands, stars, halo, sun or moon, two layers of buildings and three window colors.
const skies = {
  dawn: [0x686eaf, 0x9285cd, 0xc393d2, 0xec9eb9, 0xffb4a0, 0xffc6a6, 0xffd79c, 0xffe6b2,
    0xffe3cd, 0xffbc89, 0xfff3c7, 0x987fa9, 0x504f81, 0xf3b390, 0xfed485, 0xb6bbe6],
  day: [0x459af0, 0x59aff6, 0x6abdf9, 0x85d5ff, 0x98deff, 0xafe8ff, 0xc9eefa, 0xe4f4f4,
    0xd7f3ff, 0xffed99, 0xffffdb, 0x678dc2, 0x365786, 0xa4d2ea, 0xacccef, 0x668cba],
  dusk: [0x5e4aaf, 0x824eae, 0xaa5dab, 0xd3619a, 0xf17d86, 0xff9768, 0xffb571, 0xffda83,
    0xffc3b3, 0xffb647, 0xffef99, 0x774580, 0x422b62, 0xffaf67, 0xffe290, 0xb587e1],
  night: [0x13183f, 0x202052, 0x302868, 0x45357b, 0x5e4187, 0x835096, 0xa4619a, 0xc477aa,
    0xbbc7ff, 0xa2e1ff, 0xfff7dc, 0x39346d, 0x181839, 0x756dcd, 0xffb570, 0x57deff]
}
const dayMs = 86400000
const shanghai = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23'
})

function localTime(now) {
  const { year, month, day, hour } = Object.fromEntries(
    shanghai.formatToParts(now).map(part => [part.type, part.value])
  )
  const phase = hour < 5 || hour >= 19 ? 'night' : hour < 9 ? 'dawn' : hour < 16 ? 'day' : 'dusk'
  return { today: [year, month, day].join('-'), phase }
}

function activity(days, today) {
  const window = days.filter(d => d.date <= today).slice(-28)
  assert.equal(window.length, 28, 'Incomplete GitHub calendar')
  const last = Date.parse(window.at(-1).date)
  // GitHub can still be on the previous date shortly after midnight in Shanghai.
  assert.ok(Date.parse(today) - last <= dayMs, 'Stale GitHub calendar')
  return window.map(({ date, contributionLevel }, i) => {
    assert.equal(Date.parse(date), last - (27 - i) * dayMs, 'Calendar gap')
    const index = levels.indexOf(contributionLevel)
    assert.ok(index >= 0, 'Unknown GitHub contribution level')
    return colors[index]
  })
}

function render(phase, lights, output) {
  assert.ok(['dawn', 'day', 'dusk', 'night'].includes(phase))
  assert.equal(lights.length, 28)
  fs.mkdirSync(output, { recursive: true })
  for (const name of ['shanghai', ...fields]) {
    const header = name === 'shanghai'
    const [width, height, frames] = header ? [1280, 560, 300] : [1152, 180, 72]
    const filename = name + '.gif'
    const data = fs.readFileSync(path.join(__dirname, 'scenes', header ? phase : 'fields', filename))
    const gif = new GifReader(data)
    assert.deepEqual([gif.width, gif.height, gif.numFrames()], [width, height, frames])
    const { palette_offset, palette_size } = gif.frameInfo(0)
    assert.equal(palette_size, 256)
    for (let i = 0; i < frames; i++) {
      const frame = gif.frameInfo(i)
      assert.ok(!frame.has_local_palette && frame.palette_offset === palette_offset)
    }
    // All frames share a palette. Entries from 227 control either the train or the view outside.
    const palette = header ? lights : skies[phase]
    palette.forEach((color, i) => data.writeUIntBE(color, palette_offset + (227 + i) * 3, 3))
    if (header) {
      const decoded = new GifReader(data)
      const rgba = Buffer.alloc(decoded.width * decoded.height * 4)
      decoded.decodeAndBlitFrameRGBA(0, rgba)
      lights.forEach((color, i) => {
        const x = 38 + Math.floor(i / 7) * 106 + [11, 29, 38, 47, 65, 74, 83][i % 7]
        const pixel = (233 * 1280 + x) * 2 * 4
        assert.equal(rgba.readUIntBE(pixel, 3), color, 'Unexpected train artwork')
      })
    }
    fs.writeFileSync(path.join(output, filename), data)
  }
}

module.exports = { localTime, activity, render, fields }
