import {
  buildSafeEmbedHtml,
  collectEmbedOrigins,
  DEFAULT_EMBED_SANDBOX,
  parseEmbedInput,
  safeEmbedSandbox,
  safeEmbedUrl,
  sanitizeCustomHtml,
} from './custom-html'

describe('Custom HTML & Safe HTTPS Embeds', () => {
  test('validates public HTTPS embed URLs and blocks unsafe/private/SSRF targets', () => {
    expect(safeEmbedUrl('https://www.google.com/maps/embed?pb=!1m18')).toBe(true)
    expect(safeEmbedUrl('https://docs.google.com/forms/d/e/1FAIpQL/viewform?embedded=true')).toBe(true)
    expect(safeEmbedUrl('https://calendly.com/kape-co/tasting')).toBe(true)
    expect(safeEmbedUrl('https://cal.com/kape-co/30min')).toBe(true)
    expect(safeEmbedUrl('https://www.bawkbox.com/widgets/reviews/123')).toBe(true)

    // Unsafe protocols, creds, SSRF, control chars
    expect(safeEmbedUrl('http://www.google.com/maps/embed')).toBe(false)
    expect(safeEmbedUrl('javascript:alert(1)')).toBe(false)
    expect(safeEmbedUrl('data:text/html,<script>alert(1)</script>')).toBe(false)
    expect(safeEmbedUrl('https://localhost:8080/admin')).toBe(false)
    expect(safeEmbedUrl('https://127.0.0.1/secret')).toBe(false)
    expect(safeEmbedUrl('https://169.254.169.254/latest/meta-data/')).toBe(false)
    expect(safeEmbedUrl('https://192.168.1.1/router')).toBe(false)
    expect(safeEmbedUrl('https://10.0.0.5/internal')).toBe(false)
    expect(safeEmbedUrl('https://user:pass@example.com/embed')).toBe(false)
    expect(safeEmbedUrl('https://example.com/\r\nX-Injected: 1')).toBe(false)
  })

  test('validates iframe sandbox allowlist and rejects top-navigation escapes', () => {
    expect(safeEmbedSandbox(DEFAULT_EMBED_SANDBOX)).toBe(true)
    expect(safeEmbedSandbox('allow-scripts allow-forms')).toBe(true)
    expect(safeEmbedSandbox('')).toBe(false)
    expect(safeEmbedSandbox(undefined)).toBe(false)
    expect(safeEmbedSandbox('allow-scripts allow-top-navigation')).toBe(false)
    expect(safeEmbedSandbox('allow-top-navigation-by-user-activation')).toBe(false)
  })

  test('parses Google Maps, Google Forms, Calendly, YouTube, and Bawkbox snippets safely', () => {
    const maps = parseEmbedInput('<iframe src="https://www.google.com/maps/embed?pb=!1m18" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>')
    expect(maps.provider).toBe('Google Maps')
    expect(maps.height).toBe(450)
    expect(maps.strippedScripts).toBe(false)

    const forms = parseEmbedInput('https://docs.google.com/forms/d/e/1FAIpQLTest/viewform')
    expect(forms.provider).toBe('Google Forms')
    expect(forms.src).toContain('embedded=true')

    const yt = parseEmbedInput('https://youtu.be/dQw4w9WgXcQ')
    expect(yt.provider).toBe('YouTube')
    expect(yt.src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')

    const bawkbox = parseEmbedInput('<div class="bawkbox"><iframe src="https://www.bawkbox.com/widgets/reviews/abc" height="500"></iframe><script src="https://evil.example/x.js"></script></div>')
    expect(bawkbox.provider).toBe('Bawkbox')
    expect(bawkbox.strippedScripts).toBe(true)
    expect(bawkbox.height).toBe(500)

    const html = buildSafeEmbedHtml(bawkbox)
    expect(html).toContain(`sandbox="${DEFAULT_EMBED_SANDBOX}"`)
    expect(html).toContain('referrerpolicy="no-referrer"')
    expect(html).not.toContain('<script')
  })

  test('sanitizes custom HTML while preserving safe markup and HTTPS embeds', () => {
    const res = sanitizeCustomHtml(`
      <div class="hours" onclick="alert(1)">
        <h3>Hours</h3>
        <script>alert('xss')</script>
        <iframe src="https://calendly.com/kape/30min" srcdoc="<script>alert(1)</script>"></iframe>
        <iframe src="http://insecure.example.com/bad"></iframe>
        <a href="javascript:alert(1)">Bad</a>
      </div>
    `)
    expect(res.strippedUnsafe).toBe(true)
    expect(res.html).toContain('<h3>Hours</h3>')
    expect(res.html).toContain('https://calendly.com/kape/30min')
    expect(res.html).toContain(`sandbox="${DEFAULT_EMBED_SANDBOX}"`)
    expect(res.html).not.toContain('<script')
    expect(res.html).not.toContain('onclick')
    expect(res.html).not.toContain('srcdoc')
    expect(res.html).not.toContain('insecure.example.com')
    expect(res.html).not.toContain('javascript:')
  })

  test('collects unique validated HTTPS origins for least-privilege frame-src CSP', () => {
    const origins = collectEmbedOrigins([
      buildSafeEmbedHtml(parseEmbedInput('https://www.google.com/maps/embed?pb=1')),
      buildSafeEmbedHtml(parseEmbedInput('https://docs.google.com/forms/d/e/1/viewform')),
      buildSafeEmbedHtml(parseEmbedInput('https://www.google.com/maps/embed?pb=2')),
      '<iframe src="http://insecure.example.com/x"></iframe>',
      '<iframe src="https://127.0.0.1/ssrf"></iframe>',
    ])
    expect(origins).toEqual(['https://docs.google.com', 'https://www.google.com'])
  })
})
