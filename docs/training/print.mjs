// Run from the checkout with `node docs/training/print.mjs`. No app server is required.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright'

const source = new URL('index.html', import.meta.url)
const output = new URL('../../output/pdf/MapNow-Training-Guide.pdf', import.meta.url)
const browser = await chromium.launch({ executablePath: process.env.MAPNOW_BROWSER || undefined })

try {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => errors.push(request.url()))
  await page.emulateMedia({ media: 'print' })
  await page.goto(source.href)
  const sheets = await page.evaluate(async () => {
    await document.fonts.ready
    if ([...document.images].some((image) => !image.naturalWidth || !image.alt))
      throw Error('Check for missing guide images or descriptions.')
    const sections = [...document.querySelectorAll('.page')]
    const links = [...document.querySelectorAll('#contents a')]
    if (
      links.length !== sections.length - 1 ||
      links.some((link, index) => link.hash !== '#' + sections[index + 1].id)
    )
      throw Error('Update the contents to match the page order.')
    for (const section of sections) {
      const footer = section.querySelector('footer')
      if (
        section.scrollHeight > section.clientHeight ||
        section.scrollWidth > section.clientWidth ||
        (footer &&
          footer.getBoundingClientRect().top -
            footer.previousElementSibling.getBoundingClientRect().bottom <
            8)
      )
        throw Error('Content too large for A4 on ' + (section.id || 'cover'))
    }
    return sections.length
  })
  if (errors.length) throw Error(errors.join('\n'))

  const bytes = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  })
  const pdf = await PDFDocument.load(bytes)
  if (pdf.getPageCount() !== sheets) throw Error('Check page breaks before publishing the PDF.')
  await mkdir(new URL('.', output), { recursive: true })
  await writeFile(output, bytes)
  console.log('Wrote ' + sheets + ' pages to ' + fileURLToPath(output))
} finally {
  await browser.close()
}
