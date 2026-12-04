import {OptionConfig, TrustedHTMLFactory} from './option-config.js'

const skippedEvents = new WeakSet<Event>()

export function setTrustedHTMLFactory(
  factories: WeakMap<HTMLElement, TrustedHTMLFactory>,
  el: HTMLElement,
  optionConfig?: OptionConfig,
): void {
  const factory = optionConfig?.trustedHTML
  if (factory) {
    factories.set(el, factory)
  } else {
    factories.delete(el)
  }
}

export function skipRemainingFormatters(event: Event): void {
  skippedEvents.add(event)
  // Keep the marker until all listeners for this event have run.
  setTimeout(() => skippedEvents.delete(event), 0)
}

export function shouldSkipRejectedEvent(event: Event): boolean {
  return skippedEvents.has(event)
}

// Parses clipboard HTML into an inert document. Pages that enforce Trusted Types reject plain
// strings here, so they must pass a `trustedHTML` factory. Returns null when parsing is rejected,
// which leaves the paste to the browser's default behavior.
export function parseHTML(event: Event, html: string, factory?: TrustedHTMLFactory): Document | null {
  try {
    const input = factory ? factory(html) : html
    return new DOMParser().parseFromString(input as string, 'text/html')
  } catch {
    skipRemainingFormatters(event)
    return null
  }
}
