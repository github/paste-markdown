// A `TrustedHTML` object, or a string where Trusted Types are not enforced.
export type TrustedHTMLValue = string | object

export type TrustedHTMLFactory = (html: string) => TrustedHTMLValue

export interface OptionConfig {
  defaultPlainTextPaste?: PlainTextParams

  // Converts pasted HTML into a value `DOMParser.parseFromString` accepts. Required for HTML and
  // table paste on pages that enforce Trusted Types; return `TrustedHTML` from a sanitizing policy.
  trustedHTML?: TrustedHTMLFactory
}

interface PlainTextParams {
  urlLinks?: boolean

  // Not currently implemented behavior
  /*imageLinks?: boolean
  html?: boolean
  tables?: boolean
  text?: boolean*/
}
