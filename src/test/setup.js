/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// Node 25+ has its own global localStorage/sessionStorage (empty without
// --localstorage-file), which hides jsdom's in component tests. Vercel builds
// on Node 26, so CI does too: give jsdom tests the browser storage they expect.
const dom = globalThis.jsdom
if (dom?.window) {
  for (const name of ['localStorage', 'sessionStorage']) {
    const store = dom.window[name]
    if (store && globalThis[name] !== store) {
      Object.defineProperty(globalThis, name, { value: store, configurable: true, writable: true })
    }
  }
}
