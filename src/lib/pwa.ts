/**
 * Service-worker registration.
 *
 * `vite-plugin-pwa` precaches the whole bundle, which is what makes the app work
 * with no network: model inference is local, so once installed there is nothing
 * left to fetch. Updates are applied on the next launch rather than interrupting
 * an assessment in progress.
 */
export function registerServiceWorker(): void {
  if (import.meta.env.DEV) return
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return

  void import('virtual:pwa-register')
    .then(({ registerSW }) => {
      registerSW({ immediate: true })
    })
    .catch(() => {
      // No service worker means no offline cache — the app still runs fine.
    })
}
