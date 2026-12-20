// Run against make preview with Playwright and Chrome available:
// PREVIEW_URL=http://127.0.0.1:8000 node tests/terminal/afterhours.test.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = new URL(process.env.PREVIEW_URL || 'http://127.0.0.1:8000').origin;

async function check(browser, width) {
    const phone = width === 390;
    const page = await browser.newPage({
        viewport: { width, height: phone ? 844 : 800 },
        hasTouch: phone,
        reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(10000);
    const errors = [],
        requested = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        requested.push(url.pathname);
        if (route.request().isNavigationRequest()) {
            return route.fetch().then((response) =>
                route.fulfill({
                    response,
                    headers: {
                        ...response.headers(),
                        'Content-Security-Policy':
                            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:",
                    },
                }),
            );
        }
        return route.continue();
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('.st-button').click();
    const input = page.locator('#st-input');
    const play = async (command) => {
        await input.fill(command);
        await input.press('Enter');
    };
    assert.ok(!requested.some((path) => /afterhours|landscape|ontology-/.test(path)));
    await play('hack the planet');
    await page.waitForSelector('.ah-marker');
    await page.waitForFunction(() => document.querySelector('.ah-info').innerText.includes('★'));
    assert.equal(await page.locator('.ah-marker').count(), 7);
    const reachable = await page.locator('.ah-marker').evaluateAll((items) =>
        items.map((item) => {
            const r = item.getBoundingClientRect();
            return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === item;
        }),
    );
    assert.ok(reachable.every(Boolean), JSON.stringify(reachable));
    await page.locator('.ah-flight button').nth(2).click();
    assert.match(await page.locator('.ah-info').innerText(), /iCube/);
    await page.getByText('Tour', { exact: true }).click();
    await page.getByText('Stop', { exact: true }).click();
    await page.keyboard.press('4');
    assert.match(await page.locator('.ah-info').innerText(), /Storage drivers/);
    const scene = (id) => page.locator('.ah-top select').selectOption(id);
    const crt = page.getByRole('button', { name: 'CRT', exact: true });
    assert.equal(await crt.getAttribute('aria-pressed'), 'true');
    assert.match(
        await page.locator('.ah').evaluate((el) => getComputedStyle(el, '::after').backgroundImage),
        /repeating-linear-gradient/,
    );
    await crt.click();
    await scene('stack');
    assert.equal(await crt.getAttribute('aria-pressed'), 'false');
    await crt.click();
    await page.getByText('Start', { exact: true }).click();
    await page.keyboard.press('Space');
    assert.equal(await page.locator('.ah-stack strong').innerText(), '000010');
    await page.locator('.ah-stack-keys button').last().click();
    assert.equal(await page.locator('.ah-stack strong').innerText(), '000020');
    await page.keyboard.press('p');
    await page.waitForSelector('.ah-stack button:text("Resume")');
    assert.ok(await page.locator('.ah').evaluate((el) => el.scrollWidth <= el.clientWidth));
    await scene('pi');
    await page.getByText('Delete identity').click();
    await page.getByText('Restore record').click();
    await page.waitForSelector('.ah-file a');
    await scene('matrix');
    await page.locator('.follow').click();
    await page.locator('.ah-rabbit').click();
    await page.waitForSelector('.ah-file');
    for (const id of ['red', 'blue', 'encom', 'hollywood', 'enterprise', 'sandwich']) {
        await scene(id);
        await page.waitForSelector('[data-scene="' + id + '"]');
    }
    await scene('manifesto');
    assert.equal(await page.locator('.ah-top optgroup').count(), 4);
    await page.waitForSelector('.ah-paper a[href="https://phrack.org/issues/7/hackers-manifesto"]');
    await page.getByText('JM / My first website →').click();
    assert.ok(await page.locator('.ah-stage').evaluate((el) => el.scrollWidth <= el.clientWidth));
    await page.getByText('Next »').click();
    await page.getByText('Glacier / The Empty Slot').waitFor();
    await page.getByText('« Prev').click();
    await page.getByRole('button', { name: 'Glacier' }).click();
    await page.getByLabel('Screen name').fill('joetest');
    await page.getByText('Sign my guestbook').click();
    await page.getByText(/Thanks for stopping by, joetest/).waitFor();
    await page.waitForSelector('canvas[aria-label="Glacier fighter"]');
    await page.getByText('Swap', { exact: true }).click();
    await page.getByText('Try another ending').click();
    await page.getByText('Sign', { exact: true }).click();
    await scene('hacf');
    for (let n = 0; n < 3; n++) await page.getByText('Overclock').click();
    await page.waitForSelector('.ah-station h2:text("HALT")');
    await scene('base');
    for (const base of [2, 8, 16]) await page.getByText('Base ' + base, { exact: true }).click();
    await page.waitForSelector('.ah-station pre:text("BELONG")');
    await scene('codec');
    await page.getByText('Call back').click();
    await page.waitForSelector('.ah-station h2:text("140.85")');
    await scene('unix');
    await page.getByText('mount', { exact: true }).click();
    await page.waitForSelector('.ah-station p:text("magic word")');
    await page.getByText('please', { exact: true }).click();
    await page.getByText('Restore power →').click();
    for (const i of [2, 3]) await page.locator('.ah-actions button').nth(i).click();
    await page.getByText('Power the grid', { exact: false }).click();
    await scene('wargames');
    await page.locator('.ah-board button').first().click();
    assert.equal(await page.locator('.ah-board button:disabled').count(), 2);
    await scene('konami');
    await page.getByText('Start', { exact: true }).click();
    await page.getByText('IDDQD').click();
    await page.waitForSelector('.ah-arcade small:text("GOD MODE")');
    const exit = async () => {
        await page.keyboard.press('Escape');
        await page.waitForSelector('.ah', { state: 'detached' });
    };
    await exit();
    for (const [cmd, target] of [
        ['tetris', 'stack'],
        ['all ur base are belong to us', 'base'],
        ['snake', 'codec'],
        ['hacker manifesto', 'manifesto'],
        ['geocities', 'geocities'],
        ['halt and catch fire', 'hacf'],
        ["it's a unix system", 'unix'],
        ['karp --enterprise', 'enterprise'],
        ['zero cool', 'gibson'],
        ['sudo make me a sandwich', 'sandwich'],
    ]) {
        await play(cmd);
        await page.waitForSelector('[data-scene="' + target + '"]');
        await exit();
    }
    await play('pi');
    await page.locator('.ah-file a[href="/#experience"]').click();
    await page.waitForSelector('.ah', { state: 'detached' });
    await page.waitForSelector('.st-panel', { state: 'hidden' });
    await page.waitForURL('**/#experience');
    assert.equal(await page.locator('#drawer-experience').evaluate((el) => el.open), true);
    await page.locator('.st-pi').press('Enter');
    await page.waitForSelector('.ah-file');
    await exit();
    for (const key of [
        'ArrowUp',
        'ArrowUp',
        'ArrowDown',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'ArrowLeft',
        'ArrowRight',
        'b',
        'a',
    ])
        await page.keyboard.press(key);
    await page.waitForSelector('.ah-arcade');
    await exit();
    // Simulate disabled hardware acceleration on the shared mobile link.
    if (phone)
        await page.addInitScript(() => {
            const get = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
                return kind === 'webgl' ? null : get.call(this, kind, ...args);
            };
        });
    await page.goto(origin + '/?egg=gibson', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ah-marker');
    if (!phone) await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.locator('.ah-marker').nth(3).click();
    assert.match(await page.locator('.ah-info').innerText(), /Storage drivers/);
    await exit();
    assert.equal(new URL(page.url()).searchParams.has('egg'), false);
    await page.goto(origin + '/?egg=stack', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ah-crt .ah-stack');
    await exit();
    assert.deepEqual(errors, []);
    console.log('After hours passed', width);
    await page.close();
}

(async () => {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        for (const width of [1280, 390]) await check(browser, width);
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
