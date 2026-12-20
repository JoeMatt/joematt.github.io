const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:8000';
const path = '/consulting/small-business/';

(async () => {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        for (const width of [1440, 390, 320]) {
            const page = await browser.newPage({
                viewport: { width, height: 900 }, reducedMotion: 'reduce', hasTouch: width < 600
            });
            page.setDefaultTimeout(8000);
            const errors = [];
            page.on('pageerror', err => errors.push(err.message));
            await page.goto(base + path);
            await page.waitForSelector('#printshop');
            const choices = page.locator('[data-example]');
            const cases = [
                [/no charge/, /manager/],
                [/matching photo ID/, /verify/],
                [/still need/, /confirmed your banners/]
            ];
            for (const [i, responses] of cases.entries()) {
                await choices.nth(i).click();
                assert.equal(await choices.nth(i).getAttribute('aria-pressed'), 'true');
                await page.click('#printshop summary');
                assert.ok(await page.isVisible('#source'));
                assert.match(await page.innerText('#policy'), new RegExp('^0' + (i + 1)));
                await page.click('#printshop summary');
                for (const [index, reply] of responses.entries()) {
                    await page.selectOption('#order', { index });
                    assert.match(await page.innerText('#draft'), reply);
                    const hold = i === 2 ? index === 0 : index === 1;
                    assert.equal(await page.innerText('#review'), hold ? 'Flag for follow-up' : 'Approve draft');
                    await page.click('#review');
                    assert.match(await page.innerText('#result'), hold ? /Flagged/ : /Approved/);
                    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
                }
            }
            await page.click('.business a[href="/consulting/"]');
            await page.click('#llm-setup a[href="' + path + '"]');
            await page.waitForSelector('#printshop');
            await choices.nth(2).click();
            assert.match(await page.innerText('#draft'), /still need/);
            assert.deepEqual(errors, []);
            console.log(width, 'six outcomes and return navigation passed');
            await page.close();
        }
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
