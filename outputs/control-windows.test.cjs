'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { buildLaunch, run } = require('./control-windows.cjs')

test('USB control is enabled without audio, clipboard sync, recording or TCP/IP', () => {
  const spec = buildLaunch([], {})
  assert.equal(spec.file, 'scrcpy')
  for (const value of ['--select-usb', '--no-audio', '--no-clipboard-autosync', '--max-fps=30']) {
    assert.ok(spec.args.includes(value))
  }
  assert.ok(!spec.args.some(value => /--record|--tcpip|--no-control/.test(value)))
})
test('optional read-only mode', () => {
  assert.ok(buildLaunch(['--solo-ver'], {}).args.includes('--no-control'))
})
test('optional fullscreen', () => {
  assert.ok(buildLaunch(['--pantalla-completa'], {}).args.includes('--fullscreen'))
})
test('inspection does not request a connection', () => {
  assert.deepEqual(buildLaunch(['--verificar'], {}).args, ['--version'])
})
test('invalid or repeated arguments rejected', () => {
  for (const argv of [['--tcpip'], ['--record=file.mp4'], ['--solo-ver', '--solo-ver'], ['--verificar', '--solo-ver']]) {
    assert.throws(() => buildLaunch(argv, {}))
  }
})
test('custom executable path, ADB override and isolation of inherited device selector', () => {
  const env = { STEREN_SCRCPY: 'C:\\tools\\scrcpy.exe', STEREN_ADB: 'C:\\tools\\adb.exe', ANDROID_SERIAL: 'unrelated-device' }
  const spec = buildLaunch([], env)
  assert.equal(spec.file, env.STEREN_SCRCPY)
  assert.equal(spec.env.ADB, env.STEREN_ADB)
  assert.ok(!('ANDROID_SERIAL' in spec.env))
  assert.equal(env.ANDROID_SERIAL, 'unrelated-device')
})
test('help does not invoke external tools', async () => {
  assert.equal(await run(['--ayuda'], {}, () => { throw Error('unexpected spawn') }), 0)
})
test('child receives argument array with no shell and exit code is propagated', async () => {
  const code = await run([], {}, (file, args, options) => {
    assert.equal(file, 'scrcpy')
    assert.ok(args.includes('--select-usb'))
    assert.equal(options.shell, false)
    const child = new EventEmitter()
    queueMicrotask(() => child.emit('close', 0))
    return child
  })
  assert.equal(code, 0)
})
test('missing executable is a recoverable failure', async () => {
  const code = await run([], {}, () => {
    const child = new EventEmitter()
    queueMicrotask(() => child.emit('error', { code: 'ENOENT' }))
    return child
  })
  assert.equal(code, 1)
})
test('abnormal exit reports failure', async () => {
  const code = await run([], {}, () => {
    const child = new EventEmitter()
    queueMicrotask(() => child.emit('close', null, 'SIGTERM'))
    return child
  })
  assert.equal(code, 1)
})
