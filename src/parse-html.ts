import {OptionConfig, TrustedHTMLFactory} from './option-config.js'

const trustedHTMLFactories = new WeakMap<HTMLElement, TrustedHTMLFactory>()

export function setTrustedHTMLFactory(el: HTMLElement, optionConfig?: OptionConfig): void {
  const factory = optionConfig?.trustedHTML
  if (factory) {
    trustedHTMLFactories.set(el, factory)
  } else {
    trustedHTMLFactories.delete(el)
  }
}

// Parses clipboard HTML into an inert document. Pages that enforce Trusted Types reject plain
// strings here, so they must pass a `trustedHTML` factory. Returns null when parsing is rejected,
// which leaves the paste to the browser's default behavior.
export function parseHTML(el: HTMLElement, html: string): Document | null {
  const factory = trustedHTMLFactories.get(el)
  try {
    const input = factory ? factory(html) : html
    return new DOMParser().parseFromString(input as string, 'text/html')
  } catch {
    return null
  }
}
