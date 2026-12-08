import { loadHome, addBadge, failMessage } from '/preview/borrow.js';

try {
    const home = await loadHome();
    document.querySelector('#pv').replaceChildren(...[home.nav, home.hero].filter(Boolean));
    addBadge('bento');
} catch (err) {
    failMessage(err);
}
