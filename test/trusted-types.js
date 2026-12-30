import {
  installHTML,
  installTable,
  installText,
  subscribe,
  uninstallHTML,
  uninstallTable,
  uninstallText,
} from '../src/index.ts'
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
const tableMarkdown = 'name | origin\n--- | ---\nhubot | github\nbender | futurama'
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
    uninstallHTML(textarea)
    uninstallTable(textarea)
    uninstallText(textarea)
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

    it('does not let markdown or image handlers consume a rejected table paste', function () {
      let observed = false
      textarea.addEventListener('paste', () => {
        observed = true
      })
      const event = paste(textarea, {
        'text/html': tableHtml,
        'text/x-gfm': '# markdown',
        'text/uri-list': 'https://example.com/image.png',
      })
      assert.equal(textarea.value, '')
      assert.isFalse(event.defaultPrevented)
      assert.isTrue(observed)
    })

    it('does not link a selected label after table parsing is rejected', function () {
      textarea.value = 'label'
      textarea.select()
      const event = paste(textarea, {'text/html': tableHtml, 'text/plain': 'https://example.com/'})
      assert.equal(textarea.value, 'label')
      assert.isFalse(event.defaultPrevented)
    })

    it('does not let the image handler consume a rejected table drop', function () {
      const transfer = new DataTransfer()
      transfer.setData('text/html', tableHtml)
      transfer.setData('text/uri-list', 'https://example.com/image.png')
      const event = new DragEvent('drop', {dataTransfer: transfer, cancelable: true})
      textarea.dispatchEvent(event)
      assert.equal(textarea.value, '')
      assert.isFalse(event.defaultPrevented)
    })

    it('allows the same event to be dispatched again after rejection', async function () {
      const transfer = new DataTransfer()
      transfer.setData('text/html', tableHtml)
      const event = new ClipboardEvent('paste', {clipboardData: transfer, cancelable: true})
      textarea.dispatchEvent(event)
      assert.isFalse(event.defaultPrevented)

      await new Promise(resolve => setTimeout(resolve, 0))
      subscription.unsubscribe()
      subscription = subscribe(textarea, {trustedHTML: html => policy.createHTML(html)})
      textarea.dispatchEvent(event)
      assert.include(textarea.value, tableMarkdown)
      assert.isTrue(event.defaultPrevented)
    })
  })

  it('keeps the HTML factory when the table installer has no factory', function () {
    installHTML(textarea, {trustedHTML: html => policy.createHTML(html)})
    installTable(textarea)
    const event = paste(textarea, {'text/html': linkHtml, 'text/plain': 'Read the docs first'})
    assert.equal(textarea.value, 'Read [the docs](https://github.com/) first')
    assert.isTrue(event.defaultPrevented)
  })

  it('keeps the table factory when the HTML installer has no factory', function () {
    installTable(textarea, {trustedHTML: html => policy.createHTML(html)})
    installHTML(textarea)
    const event = paste(textarea, {'text/html': tableHtml})
    assert.include(textarea.value, tableMarkdown)
    assert.isTrue(event.defaultPrevented)
  })

  it('uses the factory configured for each installer', function () {
    const inputs = []
    installHTML(textarea, {
      trustedHTML: html => {
        inputs.push('html')
        return policy.createHTML(html)
      },
    })
    installTable(textarea, {
      trustedHTML: html => {
        inputs.push('table')
        return policy.createHTML(html)
      },
    })
    paste(textarea, {'text/html': linkHtml, 'text/plain': 'Read the docs first'})
    paste(textarea, {'text/html': tableHtml})
    assert.deepEqual(inputs, ['html', 'table'])
  })

  it('does not link the wrong repeated text when the factory removes content', function () {
    subscription = subscribe(textarea, {
      // eslint-disable-next-line github/unescaped-html-literal
      trustedHTML: html => policy.createHTML(html.replace('<span>docs </span>', '')),
    })
    // eslint-disable-next-line github/unescaped-html-literal
    const html = '<span>docs </span><a href="https://example.com/">docs</a>'
    const event = paste(textarea, {'text/html': html, 'text/plain': 'docs docs'})
    assert.equal(textarea.value, '')
    assert.isFalse(event.defaultPrevented)
  })

  it('does not link the wrong repeated text when the factory removes whitespace', function () {
    subscription = subscribe(textarea, {
      trustedHTML: html => policy.createHTML(html.replace('a a ', 'aa')),
    })
    // eslint-disable-next-line github/unescaped-html-literal
    const html = '<span>a a </span><a href="https://example.com/">a</a>'
    const event = paste(textarea, {'text/html': html, 'text/plain': 'a a a'})
    assert.equal(textarea.value, '')
    assert.isFalse(event.defaultPrevented)
  })

  it('lets later formatters skip content that no longer aligns', function () {
    installHTML(textarea, {
      trustedHTML: html => policy.createHTML(html.replace('a a ', 'aa')),
    })
    installText(textarea)
    // eslint-disable-next-line github/unescaped-html-literal
    const html = '<span>a a </span><a href="https://example.com/">a</a>'
    const event = paste(textarea, {'text/html': html, 'text/plain': 'a a a', 'text/x-gfm': '# markdown'})
    assert.equal(textarea.value, '')
    assert.isFalse(event.defaultPrevented)
  })

  it('converts links when sanitization preserves the visible text', function () {
    subscription = subscribe(textarea, {trustedHTML: html => policy.createHTML(html)})
    // eslint-disable-next-line github/unescaped-html-literal
    const html = '<p>Read <a href="https://github.com/">the docs</a></p><script>ignored</script>'
    const event = paste(textarea, {'text/html': html, 'text/plain': 'Read the docs'})
    assert.equal(textarea.value, 'Read [the docs](https://github.com/)')
    assert.isTrue(event.defaultPrevented)
  })

  it('converts links across block and line-break whitespace with a factory', function () {
    subscription = subscribe(textarea, {trustedHTML: html => policy.createHTML(html)})
    // eslint-disable-next-line github/unescaped-html-literal
    const html = '<p>foo<br>bar <a href="https://example.com/">bar</a></p><p>baz</p>'
    const event = paste(textarea, {'text/html': html, 'text/plain': 'foo\nbar bar\n\nbaz'})
    assert.equal(textarea.value, 'foo\nbar [bar](https://example.com/)\n\nbaz')
    assert.isTrue(event.defaultPrevented)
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
