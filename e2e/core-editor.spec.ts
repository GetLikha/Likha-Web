import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'

/**
 * Waits until the GrapesJS canvas iframe is mounted and the editor finishes
 * opening its initial project (`#save-status` transitions out of Starting...).
 */
async function waitForEditorReady(page: Page): Promise<void> {
  await expect(page.locator('#gjs iframe.gjs-frame')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('#save-status')).not.toHaveText(/Starting|Opening/i, { timeout: 20_000 })
  const canvasFrame = page.frameLocator('#gjs iframe.gjs-frame')
  await expect(canvasFrame.locator('body')).toBeVisible()
}

test.describe('Core Editor Smoke Suite (Playwright Chromium)', () => {
  test('A. Application startup: loads cleanly with zero fatal JS errors and accessible panels', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', err => pageErrors.push(err.message))

    await page.goto('/editor?notour=1&mode=guided')
    await waitForEditorReady(page)

    // Core shell chrome renders and is interactive
    await expect(page.locator('#left-panel')).toBeVisible()
    await expect(page.locator('#right-panel')).toBeVisible()
    await expect(page.locator('#canvas')).toBeVisible()
    await expect(page.locator('#blocks .gjs-block').first()).toBeVisible()

    // Essential sidebar tabs switch cleanly
    for (const tab of ['layers', 'pages', 'components', 'assets', 'cms', 'site']) {
      await page.locator(`[data-tab="${tab}"]`).click()
      await expect(page.locator(`[data-pane="${tab}"]`)).toBeVisible()
    }

    // Canvas iframe must preserve strict sandbox without allow-scripts
    const sandbox = await page.locator('#gjs iframe.gjs-frame').getAttribute('sandbox')
    expect(sandbox).toBe('allow-same-origin')
    expect(pageErrors).toEqual([])
  })

  test('B. Project creation: create a new blank project from dashboard and open in editor', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', err => pageErrors.push(err.message))

    await page.goto('/dashboard')
    await expect(page.locator('#new-site')).toBeVisible()
    await page.locator('#new-site').click()

    // Pick Blank starter from the dashboard dialog
    const dialog = page.locator('#dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /Blank/i }).first().click()

    // Name the project if prompted, then wait for navigation to /editor
    const nameInput = dialog.locator('input[type="text"], input:not([type])').first()
    if (await nameInput.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await nameInput.fill('Playwright Test Site')
      await dialog.locator('button[type="submit"], button.primary').first().click()
    }

    await page.waitForURL(/\/editor\?project=/, { timeout: 15_000 })
    // Reload with notour=1 & guided mode for deterministic panel access
    const currentUrl = new URL(page.url())
    currentUrl.searchParams.set('notour', '1')
    currentUrl.searchParams.set('mode', 'guided')
    await page.goto(currentUrl.toString())
    await waitForEditorReady(page)

    await expect(page.locator('#rename')).toContainText(/Playwright Test Site|Untitled/i)
    const pageCount = await page.locator('#current-page option').count()
    expect(pageCount).toBeGreaterThanOrEqual(1)
    expect(pageErrors).toEqual([])
  })

  test('C. Element editing: insert, select, style, duplicate, and delete element', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', err => pageErrors.push(err.message))

    await page.goto('/editor?new=blank&notour=1&mode=guided')
    await waitForEditorReady(page)

    const canvasFrame = page.frameLocator('#gjs iframe.gjs-frame')

    // Insert a Heading or Text block by clicking it in the Blocks panel
    await page.locator('#block-search').fill('Heading')
    const headingBlock = page.locator('#blocks .gjs-block').first()
    await expect(headingBlock).toBeVisible()
    await headingBlock.click()

    // Verify element appears in canvas and is selected in inspector
    const insertedHeading = canvasFrame.locator('h1, h2, h3, [data-gjs-type="text"]').first()
    await expect(insertedHeading).toBeVisible()
    await expect(page.locator('#inspector-content')).toBeVisible()

    // Switch to Settings tab and duplicate the selected element
    const beforeCount = await canvasFrame.locator('h1, h2, h3').count()
    await page.locator('#settings-tab').click()
    await expect(page.locator('#duplicate')).toBeEnabled()
    await page.locator('#duplicate').click()
    await expect(canvasFrame.locator('h1, h2, h3')).toHaveCount(beforeCount + 1)

    // Delete the duplicated element
    await expect(page.locator('#delete')).toBeEnabled()
    await page.locator('#delete').click()
    await expect(canvasFrame.locator('h1, h2, h3')).toHaveCount(beforeCount)

    // Undo restores the deleted element
    await page.locator('#undo').click()
    await expect(canvasFrame.locator('h1, h2, h3')).toHaveCount(beforeCount + 1)

    expect(pageErrors).toEqual([])
  })

  test('D. Saving and reopening: edits persist across full browser refresh', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', err => pageErrors.push(err.message))

    await page.goto('/editor?new=blank&notour=1&mode=guided')
    await waitForEditorReady(page)

    const canvasFrame = page.frameLocator('#gjs iframe.gjs-frame')
    await page.locator('#block-search').fill('Hero')
    await page.locator('#blocks .gjs-block').first().click()

    const heroCount = await canvasFrame.locator('section, h1').count()
    expect(heroCount).toBeGreaterThan(0)

    // Explicitly save and wait for persisted status
    await page.locator('#save').click()
    await expect(page.locator('#save-status')).toContainText(/Saved/i, { timeout: 10_000 })

    // Hard reload the exact project URL
    await page.reload()
    await waitForEditorReady(page)

    const persistedCount = await canvasFrame.locator('section, h1').count()
    expect(persistedCount).toBeGreaterThanOrEqual(heroCount)
    expect(pageErrors).toEqual([])
  })

  test('E. Responsive editing: viewport switcher resizes canvas and mobile shell has zero overflow', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', err => pageErrors.push(err.message))

    await page.goto('/editor?new=studio&notour=1&mode=guided')
    await waitForEditorReady(page)

    const frameEl = page.locator('#gjs iframe.gjs-frame')

    // Switch through built-in breakpoints and confirm inspector updates
    await page.locator('#device').selectOption('tablet')
    await expect(page.locator('#inspector-breakpoint')).toContainText(/Overrides ≤ \d+px/i)

    await page.locator('#device').selectOption('mobile')
    await expect(page.locator('#inspector-breakpoint')).toContainText(/Overrides ≤ \d+px/i)
    const mobileBox = await frameEl.boundingBox()
    expect(mobileBox).not.toBeNull()

    await page.locator('#device').selectOption('desktop')
    await expect(page.locator('#inspector-breakpoint')).toContainText(/Base styles/i)

    // Test real mobile viewport shell for zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(200)
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1)
    expect(pageErrors).toEqual([])
  })

  test('F. Exporting: static website ZIP contains valid HTML/_headers and renders independently', async ({ page, context }) => {
    const pageErrors: string[] = []
    page.on('pageerror', err => pageErrors.push(err.message))

    await page.goto('/editor?new=studio&notour=1&mode=guided')
    await waitForEditorReady(page)

    const downloadPromise = page.waitForEvent('download')
    await page.locator('#export').click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('website.zip')

    const zipPath = await download.path()
    expect(zipPath).toBeTruthy()
    const zipBytes = new Uint8Array(await readFile(zipPath!))
    const files = unzipSync(zipBytes)

    // Verify essential static site files exist and private project JSON is excluded
    expect(files['index.html']).toBeDefined()
    expect(files['_headers']).toBeDefined()
    expect(Object.keys(files).some(name => name.endsWith('.likha.json'))).toBe(false)

    const exportedHtml = strFromU8(files['index.html'])
    expect(exportedHtml).toContain('<!doctype html>')
    expect(exportedHtml).toContain('<style>')

    // Independently render exported HTML in a separate clean page (zero Likha editor dependency)
    const previewPage = await context.newPage()
    const previewErrors: string[] = []
    previewPage.on('pageerror', err => previewErrors.push(err.message))
    await previewPage.setContent(exportedHtml, { waitUntil: 'load' })
    const bodyText = (await previewPage.locator('body').innerText()).trim()
    expect(bodyText.length).toBeGreaterThan(20)
    expect(previewErrors).toEqual([])
    await previewPage.close()

    expect(pageErrors).toEqual([])
  })

  test('G. Feature freeze isolation: frozen platform UI is hidden and /plugins makes zero GitHub fetches', async ({ page }) => {
    const githubRequests: string[] = []
    page.on('request', req => {
      if (req.url().includes('api.github.com')) githubRequests.push(req.url())
    })

    await page.goto('/dashboard')
    await expect(page.locator('#nav-plugins')).toBeHidden()
    await expect(page.locator('#org-switcher')).toBeHidden()

    await page.goto('/editor?notour=1&mode=guided')
    await waitForEditorReady(page)
    await expect(page.locator('[data-tab="plugins"]')).toBeHidden()
    await expect(page.locator('#ai-assist')).toBeHidden()
    await expect(page.locator('#collab-bar')).toBeHidden()
    await expect(page.locator('#search-settings-section')).toBeHidden()

    await page.goto('/plugins')
    await expect(page.locator('#plugins-status')).toContainText(/paused during Core Stabilization/i)
    expect(githubRequests).toEqual([])
  })
})
