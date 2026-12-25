export async function callOwner(accessKey, body) {
  const response = await fetch('/api/owner-documents', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(accessKey ? { Authorization: `Bearer ${accessKey}` } : {}) },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  })
  return { response, result: await response.json() }
}

