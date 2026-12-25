// Retire the old standalone entry. Remove its fragment before any analytics
// loads; the old URL can no longer open the owner interface.
export function retireLegacyOwnerEntry(location, history) {
  const retired = /^\/access\/?$/.test(location.pathname)
  if (retired) history.replaceState(null, '', '/')
  return retired
}
