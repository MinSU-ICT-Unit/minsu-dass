import { useSyncExternalStore } from 'react'

const changeEvent = 'dashboard:urlchange'

function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener)
  window.addEventListener(changeEvent, listener)
  return () => {
    window.removeEventListener('popstate', listener)
    window.removeEventListener(changeEvent, listener)
  }
}

export function useViewUrl() {
  return new URL(useSyncExternalStore(subscribe, () => window.location.href))
}

function commit(url: URL, replace = false) {
  if (url.href === window.location.href) return
  if (replace) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
  window.dispatchEvent(new Event(changeEvent))
}

export function updateViewParams(values: Record<string, string | null>, replace = false) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(values)) {
    if (value === null) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  commit(url, replace)
}

export function navigateView(path: string) {
  if (window.location.pathname === path) return
  commit(new URL(path, window.location.origin))
}
