import {OptionConfig, TrustedHTMLFactory} from './option-config.js'
import {insertText} from './text.js'
import {parseHTML, setTrustedHTMLFactory, shouldSkipRejectedEvent, skipRemainingFormatters} from './parse-html.js'
import {shouldSkipFormatting} from './paste-keyboard-shortcut-helper.js'

const trustedHTMLFactories = new WeakMap<HTMLElement, TrustedHTMLFactory>()

export function install(el: HTMLElement, optionConfig?: OptionConfig): void {
  setTrustedHTMLFactory(trustedHTMLFactories, el, optionConfig)
  el.addEventListener('paste', onPaste)
}

export function uninstall(el: HTMLElement): void {
  setTrustedHTMLFactory(trustedHTMLFactories, el)
  el.removeEventListener('paste', onPaste)
}

function onPaste(event: ClipboardEvent) {
  if (shouldSkipRejectedEvent(event)) return
  const transfer = event.clipboardData
  const {currentTarget: el} = event
  if (shouldSkipFormatting(el as HTMLElement)) return
  // if there is no clipboard data, or
  // if there is no html content in the clipboard, return
  if (!transfer || !hasHTML(transfer)) return

  const field = event.currentTarget
  if (!(field instanceof HTMLTextAreaElement)) return

  if (isWithinUserMention(field)) {
    return
  }

  // Get the plaintext and html version of clipboard contents
  let plaintext = transfer.getData('text/plain')
  const textHTML = transfer.getData('text/html')
  // Replace Unicode equivalent of "&nbsp" with a space
  const textHTMLClean = textHTML.replace(/\u00A0/g, ' ').replace(/\uC2A0/g, ' ')
  if (!textHTML) return

  plaintext = plaintext.trim()
  if (!plaintext) return

  // Generate DOM tree from HTML string
  const factory = trustedHTMLFactories.get(field)
  const doc = parseHTML(event, textHTMLClean, factory)
  if (!doc) return
  if (factory && (doc.body.textContent || '').replace(/\s/g, '') !== plaintext.replace(/\s/g, '')) {
    skipRemainingFormatters(event)
    return
  }
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ALL, node =>
    node.parentNode && isLink(node.parentNode) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  )

  const markdown = convertToMarkdown(plaintext, walker, !!factory)
  if (markdown === null) {
    skipRemainingFormatters(event)
    return
  }

  // If no changes made by transforming
  if (markdown === plaintext) return

  event.stopPropagation()
  event.preventDefault()

  insertText(field, markdown)
}

function convertToMarkdown(plaintext: string, walker: TreeWalker, verifyAlignment: boolean): string | null {
  let currentNode = walker.firstChild()
  let markdown = plaintext
  let markdownIgnoreBeforeIndex = 0
  let processedTextLength = 0
  let index = 0
  const NODE_LIMIT = 10000
  const plaintextPositions: number[] = []
  if (verifyAlignment) {
    for (let position = 0; position < plaintext.length; position++) {
      if (!/\s/.test(plaintext[position])) plaintextPositions.push(position)
    }
  }

  // Walk through the DOM tree
  while (currentNode && index < NODE_LIMIT) {
    index++
    const text = isLink(currentNode)
      ? (currentNode.textContent || '').replace(/[\t\n\r ]+/g, ' ')
      : (currentNode as Text)?.wholeText || ''

    // No need to transform whitespace
    if (isEmptyString(text)) {
      currentNode = walker.nextNode()
      continue
    }

    // update value of markdownIgnoreBeforeIndex with current index if the current node is not a link
    if (!isLink(currentNode)) {
      if (verifyAlignment) processedTextLength += text.replace(/\s/g, '').length
      markdownIgnoreBeforeIndex += text.replace(/[\t\n\r ]+/g, ' ').trimStart().length
      currentNode = walker.nextNode()
      continue
    }

    // Find the index where "text" is found in "markdown" _after_ "markdownIgnoreBeforeIndex"
    const markdownFoundIndex = markdown.indexOf(text, markdownIgnoreBeforeIndex)
    // Sanitization can change whitespace enough to make an earlier identical label match.
    if (
      verifyAlignment &&
      (markdownFoundIndex < 0 ||
        markdownFoundIndex + text.search(/\S/) !==
          plaintextPositions[processedTextLength] + markdown.length - plaintext.length)
    ) {
      return null
    }
    if (verifyAlignment) processedTextLength += text.replace(/\s/g, '').length

    if (markdownFoundIndex >= 0) {
      const markdownLink = linkify(currentNode, text)
      // Transform 'example link plus more text' into 'example [link](example link) plus more text'
      // Method: 'example [link](example link) plus more text' = 'example ' + '[link](example link)' + ' plus more text'
      markdown = markdown.slice(0, markdownFoundIndex) + markdownLink + markdown.slice(markdownFoundIndex + text.length)
      markdownIgnoreBeforeIndex = markdownFoundIndex + markdownLink.length
    }

    currentNode = walker.nextNode()
  }

  // Unless we hit the node limit, we should have processed all nodes
  return index === NODE_LIMIT ? plaintext : markdown
}

function isWithinUserMention(textarea: HTMLTextAreaElement): boolean {
  const selectionStart = textarea.selectionStart || 0
  if (selectionStart === 0) {
    return false
  }

  const previousChar = textarea.value.substring(selectionStart - 1, selectionStart)
  return previousChar === '@'
}

function isEmptyString(text: string): boolean {
  return !text || text?.trim().length === 0
}

// Empty and "#" hrefs are treated as plain text, since the browser would resolve them to the current page's URL
function isLink(node: Node): node is HTMLAnchorElement {
  if ((node as HTMLElement).tagName?.toLowerCase() !== 'a') return false
  const href = (node as HTMLElement).getAttribute('href')?.trim()
  return !!href && href !== '#'
}

function hasHTML(transfer: DataTransfer): boolean {
  return transfer.types.includes('text/html')
}

// Makes markdown link from a link element, avoiding special GitHub links
function linkify(element: HTMLAnchorElement, label: string): string {
  const url = element.href || ''
  let markdown = ''

  // Don't linkify user mentions like "@octocat"
  if (isUserMention(element) || isTeamMention(element)) {
    markdown = label
    // Don't linkify things like "#123" or commit comparisons
  } else if (isSpecialLink(element) || areEqualLinks(url, label)) {
    markdown = url
    // Otherwise, make a markdown link
  } else {
    markdown = `[${label}](${url})`
  }

  return markdown
}

// Special GitHub links have either a hover card or certain class name
function isSpecialLink(link: HTMLAnchorElement): boolean {
  return (
    link.className.indexOf('commit-link') >= 0 ||
    (!!link.getAttribute('data-hovercard-type') && link.getAttribute('data-hovercard-type') !== 'user')
  )
}

// Browsers sometimes copy a stray "/" at the end of a link
// Also, unequal string casing shouldn't disqualify links from being equal
function areEqualLinks(link1: string, link2: string) {
  link1 = link1.slice(-1) === '/' ? link1.slice(0, -1) : link1
  link2 = link2.slice(-1) === '/' ? link2.slice(0, -1) : link2
  return link1.toLowerCase() === link2.toLowerCase()
}

// User mentions have a "@" and a hovercard attribute of type "user"
function isUserMention(link: HTMLAnchorElement): boolean {
  return link.textContent?.slice(0, 1) === '@' && link.getAttribute('data-hovercard-type') === 'user'
}

// Team mentions have a "@" and a hovercard attribute of type "team"
function isTeamMention(link: HTMLAnchorElement): boolean {
  return link.textContent?.slice(0, 1) === '@' && link.getAttribute('data-hovercard-type') === 'team'
}
