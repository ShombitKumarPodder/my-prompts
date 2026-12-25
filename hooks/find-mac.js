// Presses Cmd+F, then Cmd+V, in the Claude app and nowhere else. Never presses Enter.
// Exits 0 only once the keys were sent, and 3 where macOS doesn't allow them.
ObjC.import('AppKit')
ObjC.import('ApplicationServices')
ObjC.import('stdlib')
ObjC.bindFunction('CGPreflightPostEventAccess', ['bool', []])
ObjC.bindFunction('CGRequestPostEventAccess', ['bool', []])

const COMMAND = 1 << 20

const keyEvent = (key, isDown) => $.CGEventCreateKeyboardEvent($(), key, isDown)

/** The key that types `letter` while Cmd is down, or its place on a US keyboard where none does. */
function keyOf(letter, usual) {
  for (let key = 0; key < 51; key++)
    if (ObjC.unwrap($.NSEvent.eventWithCGEvent(keyEvent(key, true)).charactersByApplyingModifiers(COMMAND)) === letter) return key
  return usual
}

function press(pid, key) {
  for (const isDown of [true, false]) {
    const event = keyEvent(key, isDown)
    $.CGEventSetFlags(event, COMMAND)
    $.CGEventPostToPid(pid, event)
    delay(0.02)
  }
}

function run() {
  if (!$.CGPreflightPostEventAccess()) {
    $.CGRequestPostEventAccess() // macOS asks the person, and lists the app to allow.
    $.exit(3)
  }
  const app = $.NSWorkspace.sharedWorkspace.frontmostApplication
  if (ObjC.unwrap(app.bundleIdentifier) !== 'com.anthropic.claudefordesktop') $.exit(1)
  const f = keyOf('f', 3)
  const v = keyOf('v', 9)
  press(app.processIdentifier, f)
  delay(0.6) // The search box needs to open.
  press(app.processIdentifier, v)
}
