const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rom = (name) =>
    fs.readFileSync(require('node:path').join(__dirname, '../../static-site/arcade/roms', name));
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
                    !route.request().url().includes('?wasm') &&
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
            assert.deepEqual(
                await p.locator('.downloads a').evaluateAll((links) => links.map((link) => link.href)),
                [
                    'https://reboot-games.com/downloads/Downfall/Downfall_rom.zip',
                    'https://reboot-games.com/downloads/Superfly/SFDXv1_1-ROM.zip',
                    'https://reboot-games.com/downloads/Degz/DEGZ_rom.zip',
                    'https://reboot-games.com/downloads/RocksOff/rocksoff_rom.zip',
                    'https://reboot-games.com/downloads/Beebris/BEEBRIS_rom.zip',
                    'https://raw.githubusercontent.com/Tolbat/Particle-man/066a5e07fae40e2400e1e87fb82c5b509a91f33f/PARTICLE-MAN.rom',
                ],
            );
            assert.equal(await p.locator('#shelf button').count(), 12);
            for (let i = 0; i < 12; i++) {
                if (phone && i === 4 && !process.env.LIVE) {
                    await p.locator('#shelf button').nth(i).click();
                    await p.waitForFunction(
                        () => document.querySelector('#status').textContent === 'Needs WASM',
                    );
                    await p.goto(url + '/arcade/?wasm#240p');
                }
                await p.locator('#shelf button').nth(i).click();
                await p.waitForSelector('body.running');
                assert.match(
                    await p.locator('#core').innerText(),
                    phone && i < 4 && !process.env.LIVE ? /JS/ : /WASM/,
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
                if (i >= 4) {
                    assert.match(await p.locator('#core').innerText(), /Virtual Jaguar/i);
                    assert.ok(await p.locator('[data-key="1"]').isVisible());
                    assert.ok(
                        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
                    );
                    await p.waitForFunction(() => document.querySelector('canvas').width === 326);
                    if (i >= 8) {
                        const slug = ['ghostgrid', 'maw', 'wirewing', 'hero'][i - 8];
                        assert.equal(new URL(p.url()).hash, '#' + slug);
                        await p.waitForTimeout(900);
                        if (phone) await p.locator('[data-key="8"]').tap();
                        else await p.keyboard.press('x');
                        await p.waitForTimeout(350);
                    }
                    if (i === 7) {
                        // The yellow title gives way to a grey board after A.
                        await p.waitForFunction(
                            () =>
                                document
                                    .querySelector('canvas')
                                    .getContext('2d')
                                    .getImageData(110, 40, 1, 1).data[0] > 200,
                        );
                        if (phone) await p.locator('[data-key="8"]').tap();
                        else await p.keyboard.press('x');
                        await p.waitForFunction(
                            () =>
                                document
                                    .querySelector('canvas')
                                    .getContext('2d')
                                    .getImageData(80, 40, 1, 1).data[0] > 60,
                        );
                    }
                    if (i === 4) {
                        // Test Patterns adds red text near the top of the menu.
                        await p.waitForTimeout(2300);
                        if (phone) await p.locator('[data-key="8"]').tap();
                        else await p.keyboard.press('x');
                        await p.waitForFunction(() => {
                            const pixels = document
                                .querySelector('canvas')
                                .getContext('2d')
                                .getImageData(36, 56, 85, 14).data;
                            return pixels.some((v, k) => k % 4 === 0 && v > 170 && pixels[k + 1] < 70);
                        });
                    }
                } else if (phone && i === 2) {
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
                await p.waitForFunction(() => document.querySelector('#status').textContent === 'Saved');
                await p.locator('#pause').click();
                await p.locator('#load').click();
                await p.waitForFunction(
                    () => document.querySelector('#status').textContent === 'Restored',
                );
                console.log(width, i, 'passed');
            }
            const requests = [];
            p.on('request', (r) => requests.push([r.url(), r.method()]));
            const loadFile = async (name, buffer) => {
                const chooser = p.waitForEvent('filechooser');
                await p.locator('#insert').click();
                await (await chooser).setFiles({ name, mimeType: 'application/octet-stream', buffer });
                await p.waitForFunction(() => !document.querySelector('#insert').disabled);
            };
            await loadFile('private.JAG', rom('jag2048.jag'));
            assert.match(await p.innerText('#guide'), /private.JAG/);
            assert.equal(new URL(p.url()).hash, '');
            assert.ok(await p.locator('#load').isDisabled());
            await p.locator('#save').click();
            await p.waitForFunction(() => document.querySelector('#status').textContent === 'Saved');
            await p.locator('#reset').click();
            await p.waitForSelector('#load:enabled');
            await loadFile('private.JAG', Buffer.alloc(500));
            assert.match(await p.innerText('#notice'), /Invalid/);
            assert.ok(await p.locator('body.running').count());
            await loadFile('private.nes', rom('falling.nes'));
            assert.match(await p.innerText('#core'), /QuickNES/i);
            const drop = async (name, bytes, count = 1) =>
                p.evaluate(
                    ({ name, bytes, count }) => {
                        const dataTransfer = new DataTransfer();
                        for (let i = 0; i < count; i++)
                            dataTransfer.items.add(
                                new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], name),
                            );
                        for (const type of ['dragover', 'drop']) {
                            const e = new DragEvent(type, {
                                dataTransfer,
                                bubbles: true,
                                cancelable: true,
                            });
                            document.querySelector('canvas').dispatchEvent(e);
                            if (!e.defaultPrevented) throw Error(type);
                        }
                    },
                    { name, bytes: bytes.toString('base64'), count },
                );
            await drop('private.gb', rom('PostBot.gb'), 2);
            assert.match(await p.innerText('#notice'), /one cartridge/);
            await drop('private.gb', rom('PostBot.gb'));
            await p.waitForFunction(() =>
                document.querySelector('#guide').textContent.includes('private.gb'),
            );
            assert.match(await p.innerText('#core'), /Gambatte/i);
            await drop('renamed.jag', rom('jag2048.jag'));
            await p.waitForSelector('#load:enabled');
            assert.match(await p.innerText('#guide'), /renamed.jag/);
            assert.ok(
                requests.every(([u, method]) => method === 'GET' && !/private|renamed|roms\//.test(u)),
                JSON.stringify(requests),
            );
            console.log(width, 'local files passed');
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
