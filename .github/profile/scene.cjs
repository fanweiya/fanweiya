const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { GifReader } = require('omggif')

const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
const colors = [0x323956, 0xc85245, 0xff8e43, 0xffcf67, 0xfffee2]
const layouts = { shanghai: [560, 300], studio: [520, 120], vision: [348, 1] }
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
  for (const [name, [height, frames]] of Object.entries(layouts)) {
    const filename = name + '.gif'
    const data = fs.readFileSync(path.join(__dirname, 'scenes', phase, filename))
    const gif = new GifReader(data)
    assert.deepEqual([gif.width, gif.height, gif.numFrames()], [1280, height, frames])
    const { palette_offset, palette_size } = gif.frameInfo(0)
    assert.equal(palette_size, 256)
    for (let i = 0; i < frames; i++) {
      const frame = gif.frameInfo(i)
      assert.ok(!frame.has_local_palette && frame.palette_offset === palette_offset)
    }
    // All frames share a palette. Entries 227–254 belong to the carriage lights.
    lights.forEach((color, i) => data.writeUIntBE(color, palette_offset + (227 + i) * 3, 3))
    if (name === 'shanghai') {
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

module.exports = { localTime, activity, render }
