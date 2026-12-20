const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        for (const width of [1440, 390]) {
            const phone = width === 390;
            const p = await browser.newPage({
                viewport: { width, height: phone ? 844 : 900 },
                hasTouch: phone,
                reducedMotion: 'reduce',
            });
            const errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log(e.message);
            });
            p.on('console', (m) => {
                if (m.type() === 'error') console.log(m.text().slice(0, 160));
            });
            p.setDefaultTimeout(6000);
            await p.route('**/*', async (route) => {
                if (
                    !route
                        .request()
                        .url()
                        .startsWith(url + '/')
                )
                    return route.abort();
                if (
                    route.request().isNavigationRequest() &&
                    route.request().url().includes('/arcade/') &&
                    !process.env.LIVE
                ) {
                    const response = await route.fetch();
                    return route.fulfill({
                        response,
                        headers: {
                            ...response.headers(),
                            'content-security-policy':
                                "default-src 'self'; script-src 'self'" +
                                (phone ? '' : " 'wasm-unsafe-eval'") +
                                "; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
                        },
                    });
                }
                return route.continue();
            });
            if (!phone) {
                await p.goto(url);
                await p.locator('.st-log').getByText('> arcade', { exact: true }).click();
                await p.locator('#st-input').fill('arcade');
                await p.locator('#st-input').press('Enter');
                await p.waitForURL('**/arcade/');
            } else await p.goto(url + '/arcade/');
            await p.waitForSelector('#shelf button');
            await p.waitForTimeout(300);
            assert.equal(
                await p.locator('meta[name=robots]').getAttribute('content'),
                'noindex,nofollow',
            );
            assert.equal(await p.locator('#crt').getAttribute('aria-pressed'), 'true');
            assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            for (let i = 0; i < 4; i++) {
                await p.locator('#shelf button').nth(i).click();
                await p.waitForSelector('body.running');
                assert.match(
                    await p.locator('#core').innerText(),
                    phone && !process.env.LIVE ? /JS/ : /WASM/,
                );
                await p.waitForFunction(
                    () =>
                        new Set(
                            document
                                .querySelector('canvas')
                                .getContext('2d')
                                .getImageData(0, 0, 150, 140).data,
                        ).size > 3,
                );
                if (phone && i === 2) {
                    // Flooder's title animates before accepting Start. The gameplay
                    // palette at the left edge only appears after a successful tap.
                    await p.waitForTimeout(4000);
                    await p.getByText('Start', { exact: true }).tap();
                    await p.waitForFunction(() => {
                        const pixels = document
                            .querySelector('canvas')
                            .getContext('2d')
                            .getImageData(0, 45, 30, 90).data;
                        return pixels.some(
                            (value, k) => k % 4 === 0 && Math.abs(value - pixels[k + 2]) > 100,
                        );
                    });
                } else if (phone) await p.getByText('Start', { exact: true }).tap();
                else await p.keyboard.press('Enter', { delay: 100 });
                await p.locator('#save').click();
                assert.equal(await p.locator('#status').textContent(), 'Saved');
                await p.locator('#pause').click();
                await p.locator('#load').click();
                assert.equal(await p.locator('#status').textContent(), 'Restored');
                console.log(width, i, 'passed');
            }
            await p.locator('#crt').click();
            assert.equal(await p.locator('#crt').getAttribute('aria-pressed'), 'false');
            await p.locator('#full').click();
            await p.keyboard.press('Escape');
            assert.ok(!(await p.locator('body.big').count()));
            assert.deepEqual(errors, []);
            await p.close();
        }
    } finally {
        await browser.close();
    }
})();
