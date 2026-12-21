import assert from 'node:assert/strict'
import { createServer } from 'vite'

const { formatBytesWithConfig, normalizeByteBase } = await import('../src/utils/helper.ts')

assert.equal(normalizeByteBase(undefined), 1024)
assert.equal(normalizeByteBase(512), 1024)
assert.equal(normalizeByteBase(1000), 1000)
assert.equal(normalizeByteBase(1024), 1024)

const vite = await createServer({
  configFile: './vite.config.ts',
  logLevel: 'silent',
  server: { middlewareMode: true },
})
try {
  const { mapNode } = await vite.ssrLoadModule('/src/monitor/mapping.ts')
  const node = { id: 1, name: 'test', online: false, traffic_base: 1000 }
  assert.equal(mapNode(node).client.traffic_base, 1000)
  assert.equal(mapNode({ ...node, traffic_base: undefined }).client.traffic_base, 1024)
}
finally {
  await vite.close()
}

// 没有传进制时保持主题现有的 1024 进制行为。
assert.equal(formatBytesWithConfig(1024 ** 3, { GB: 1 }), '1.0 GB')

// 商家按千进制计量时，十亿字节应显示为 1 GB。
assert.equal(formatBytesWithConfig(1000 ** 3, { GB: 1 }, 1000), '1.0 GB')

// 同一份字节数按 1024 进制仍应显示为约 953.7 MB。
assert.equal(formatBytesWithConfig(1000 ** 3, { MB: 1 }, 1024), '953.7 MB')

console.log('traffic_base tests passed')
