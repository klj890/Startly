const urlsByScope = new Map<string, Set<string>>()

export function createObjectUrl(scope: string, blob: Blob): string {
  const url = URL.createObjectURL(blob)
  const urls = urlsByScope.get(scope) ?? new Set<string>()
  urls.add(url)
  urlsByScope.set(scope, urls)
  return url
}

export function revokeObjectUrls(scope: string): void {
  const urls = urlsByScope.get(scope)
  if (!urls) return
  for (const url of urls) URL.revokeObjectURL(url)
  urlsByScope.delete(scope)
}

export function revokeAllObjectUrls(): void {
  for (const scope of urlsByScope.keys()) revokeObjectUrls(scope)
}
