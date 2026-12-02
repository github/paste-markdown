import {subscribe} from '../src/index.ts'
import {assert} from '@open-wc/testing'

// Enforce Trusted Types for this test page. Only the test policy below may create TrustedHTML.
const csp = document.createElement('meta')
csp.httpEquiv = 'Content-Security-Policy'
csp.content = "require-trusted-types-for 'script'; trusted-types paste-markdown-test"
document.head.append(csp)

const policy = window.trustedTypes.createPolicy('paste-markdown-test', {
  createHTML: html => html.replace(/<script[\s\S]*?<\/script>/gi, ''),
})

/* eslint-disable github/unescaped-html-literal */
const tableHtml =
  '<meta charset="utf-8"><table><thead><tr><th>name</th><th>origin</th></tr></thead>' +
  '<tbody><tr><td>hubot</td><td>github</td></tr><tr><td>bender</td><td>futurama</td></tr></tbody></table>'
const tableMarkdown = 'name | origin\n-- | --\nhubot | github\nbender | futurama'
const linkHtml = '<p>Read <a href="https://github.com/">the docs</a> first</p>'
/* eslint-enable github/unescaped-html-literal */

describe('paste-markdown with Trusted Types enforced', function () {
  let subscription
  let textarea

  beforeEach(function () {
    textarea = document.createElement('textarea')
    document.body.append(textarea)
  })

  afterEach(function () {
    if (subscription) subscription.unsubscribe()
    subscription = undefined
    textarea.remove()
  })

  it('rejects plain strings passed to DOMParser', function () {
    assert.throws(() => new DOMParser().parseFromString('hi', 'text/html'), TypeError)
  })

  describe('with a trustedHTML factory', function () {
    let factoryInputs

    beforeEach(function () {
      factoryInputs = []
      subscription = subscribe(textarea, {
        trustedHTML: html => {
          factoryInputs.push(html)
          return policy.createHTML(html)
        },
      })
    })

    it('turns html tables into markdown', function () {
      const event = paste(textarea, {'text/html': tableHtml})
      assert.include(textarea.value, tableMarkdown)
      assert.isTrue(event.defaultPrevented)
      assert.deepEqual(factoryInputs, [tableHtml])
    })

    it('turns html links into markdown links', function () {
      const event = paste(textarea, {'text/html': linkHtml, 'text/plain': 'Read the docs first'})
      assert.equal(textarea.value, 'Read [the docs](https://github.com/) first')
      assert.isTrue(event.defaultPrevented)
      assert.deepEqual(factoryInputs, [linkHtml])
    })
  })

  describe('without a trustedHTML factory', function () {
    beforeEach(function () {
      subscription = subscribe(textarea)
    })

    it('leaves table paste to the browser', function () {
      const event = paste(textarea, {'text/html': tableHtml})
      assert.equal(textarea.value, '')
      assert.isFalse(event.defaultPrevented)
    })

    it('leaves html link paste to the browser', function () {
      const event = paste(textarea, {'text/html': linkHtml, 'text/plain': 'Read the docs first'})
      assert.equal(textarea.value, '')
      assert.isFalse(event.defaultPrevented)
    })
  })
})

function paste(textarea, data) {
  const dataTransfer = new DataTransfer()
  for (const key in data) {
    dataTransfer.setData(key, data[key])
  }
  const event = new ClipboardEvent('paste', {clipboardData: dataTransfer, cancelable: true})
  textarea.dispatchEvent(event)
  return event
}
