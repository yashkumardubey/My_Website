// Capture the private fragment before mounting React or analytics. Never persist
// the bearer key in browser storage or send it in a URL/query parameter.
export function readPrivateEntry(location, history) {
  const privateVisit = /^\/access\/?$/.test(location.pathname)
  if (!privateVisit) return { privateVisit: false, accessKey: null }
  const match = /^#([a-f0-9]{64})$/.exec(location.hash)
  if (location.hash) history.replaceState(null, '', match ? '/access' : '/')
  return { privateVisit: true, accessKey: match?.[1] ?? null }
}
