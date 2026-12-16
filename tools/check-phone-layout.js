'use strict';

// node tools/check-phone-layout.js  (requires Playwright and Google Chrome)
// Run against a fresh, temporary preview server, never the active event.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium, devices } = require('playwright');

async function checkPhone(browser, baseURL, width, height, barHeight, scale) {
  const viewport = { width, height };
  const context = await browser.newContext({
    ...devices['Pixel 5'], viewport, screen: viewport, baseURL,
    storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: [{
      name: 'wall_guest_v1', value: JSON.stringify({ id: 'preview', name: 'Alex', token: 'preview' })
    }] }] }
  });
  // The wall loads React and Babel from unpkg. Only the fixture server may
  // receive API requests, including the generated test image.
  await context.route('**/*', route => {
    const req = route.request();
    const { origin } = new URL(req.url());
    if (origin === baseURL || (origin === 'https://unpkg.com' && req.resourceType() === 'script')) {
      return route.continue();
    }
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const button = name => page.getByRole('button', { name });
  const nav = page.locator('.wg-nav');

  // The system bar covers the bottom of the visible screen, not the bottom
  // of the longer CSS page. Check the actual zoom and hit test each tap target.
  async function check(target, label, above) {
    await target.waitFor();
    const bounds = await target.evaluate(el => {
      const { scale, height, width, offsetTop, offsetLeft } = visualViewport;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        scale, clear: (height + offsetTop - r.bottom) * scale,
        visible: r.top >= offsetTop - 1 && r.left >= offsetLeft - 1 && r.right <= width + offsetLeft + 1,
        bottom: r.bottom, tappable: el.contains(hit), hit: hit?.outerHTML.slice(0, 80)
      };
    });
    assert.ok(Math.abs(bounds.scale - scale) < .01, label + ' has unexpected zoom ' + bounds.scale);
    assert.ok(bounds.clear >= barHeight - 1, label + ' leaves only ' + bounds.clear + ' px above the screen edge');
    assert.ok(bounds.visible, label + ' is clipped');
    assert.ok(bounds.tappable, label + ' covered by ' + bounds.hit);
    if (above) {
      const top = await above.evaluate(el => el.getBoundingClientRect().top);
      assert.ok(bounds.bottom <= top + 1, label + ' overlaps ' + above);
    }
  }

  async function checkNav() {
    for (const key of ['home', 'notes', 'quiz']) {
      await check(nav.locator('[data-k="' + key + '"]'), key + ' menu button');
    }
  }

  // Short or landscape screens may need to scroll before the last control.
  async function checkLast(target, label, above) {
    await target.evaluate(el => el.scrollIntoView({ block: 'end' }));
    await check(target, label, above);
  }

  // A valid JPEG can still be a blank camera frame. The preview's sample
  // portrait contains both light and dark areas, even at low resolution.
  async function captureAndReview() {
    await button('Take photo').click();
    const review = page.getByRole('img', { name: 'Captured selfie', exact: true });
    await review.waitFor();
    const shot = await review.evaluate(async img => {
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 16;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 16, 16);
      const pixels = ctx.getImageData(0, 0, 16, 16).data;
      const light = [];
      for (let i = 0; i < pixels.length; i += 4) {
        light.push((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3);
      }
      const r = img.getBoundingClientRect();
      return {
        width: img.naturalWidth, height: img.naturalHeight,
        visible: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === img,
        contrast: Math.max(...light) - Math.min(...light), src: img.src
      };
    });
    assert.ok(shot.width > 0 && shot.height > 0 && shot.visible, 'Captured selfie is hidden or empty');
    assert.ok(shot.contrast > 35, 'Captured selfie is blank');
    return shot.src;
  }

  try {
    await context.request.post('/api/preview/reset');
    await page.goto('/quiz.html?view=home' + (scale === .75 ? '' : '&scale=' + scale));
    await checkNav();
    await checkLast(page.locator('.hub').last(), 'Quiz shortcut', nav);

    await page.goto('/?guest=1&channel=type');
    const form = page.locator('.n8n-guest-entry');
    const banner = page.locator('.wg-quiz');
    await banner.waitFor();
    await checkNav();
    await check(banner.locator('a'), 'Quiz banner', nav);
    await check(banner.locator('button'), 'Dismiss quiz banner', nav);
    const submit = button('Send typed note');
    await submit.waitFor();
    const note = form.getByPlaceholder('type your message...');
    await note.fill('Congratulations!');
    // Approximate a keyboard that resizes the page while the text area has focus.
    await page.setViewportSize({ width, height: Math.max(300, height - 270) });
    await checkNav();
    await form.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await check(submit, 'Send with resized keyboard viewport', banner);
    await note.blur();
    await page.setViewportSize(viewport);
    await form.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await check(submit, 'Send typed note', banner);
    await submit.click();
    await check(button('Send without a photo'), 'Send without photo');
    const choose = button(/Choose a photo/);
    await check(choose, 'Choose a photo');
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), choose.click()]);
    const image = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
    await picker.setFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
    const send = button('Save framing & send');
    await checkLast(send, 'Save framing & send');
    await check(page.locator('.n8n-photo-editor').getByText('Back', { exact: true }), 'Back from framing');
    const [reply] = await Promise.all([page.waitForResponse('**/api/guest-message'), send.click()]);
    assert.deepEqual((await reply.json()).preview, { sent: 1, hasPhoto: true });
    await checkNav();

    await page.reload();
    await banner.waitFor();
    await note.fill('Best wishes!');
    await submit.click();
    await button(/Take a selfie/).click();
    await captureAndReview();
    await button('Retake').click();
    const captured = await captureAndReview();
    await check(button('Use this photo'), 'Use this photo');
    await button('Use this photo').click();
    await send.waitFor();
    const crops = page.locator('.n8n-photo-crop-stage img');
    assert.equal(await crops.count(), 3);
    assert.ok(await crops.evaluateAll(async (images, src) => {
      await Promise.all(images.map(img => img.decode()));
      return images.every(img => img.src === src && img.naturalWidth > 0 && img.naturalHeight > 0);
    }, captured), 'Photo editor lost the captured selfie');
    const [sent] = await Promise.all([page.waitForResponse('**/api/guest-message'), send.click()]);
    const receipt = await sent.json();
    assert.deepEqual(receipt.preview, { sent: 2, hasPhoto: true });
    assert.ok(receipt.submitted.selfie === captured, 'Submitted selfie differs from the review');
    await checkNav();

    await page.goto('/quiz.html');
    await checkNav();
    await checkLast(page.locator('#play'), 'Start quiz', nav);
    await page.locator('#play').click();
    const lastAnswer = page.locator('.phone .opt').last();
    await lastAnswer.waitFor();
    await nav.waitFor({ state: 'hidden' });
    await checkLast(lastAnswer, 'Last answer');
    assert.deepEqual(errors, []);
    console.log('PASS ' + width + 'x' + height + ' at ' + scale + ' zoom with a ' + barHeight + ' px Android bar');
  } finally {
    await context.close();
  }
}

async function main() {
  const server = spawn(process.execPath, [require.resolve('./phone-preview.js')], {
    env: { ...process.env, PHONE_PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true
  });
  let browser;
  try {
    const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) });
    const baseURL = String(startup).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    assert.ok(baseURL, 'Preview did not start');
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    await checkPhone(browser, baseURL, 360, 640, 56, .75);
    await checkPhone(browser, baseURL, 412, 820, 48, .75);
    await checkPhone(browser, baseURL, 360, 640, 56, 1);
    await checkPhone(browser, baseURL, 640, 360, 56, .75);
  } finally {
    server.kill();
    if (browser) await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
