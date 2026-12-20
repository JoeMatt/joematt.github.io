// A local, deterministic walkthrough. No customer records or model credentials.
(window.__pages ||= {}).printshop = function (signal) {
    const root = document.querySelector('#printshop');
    if (!root) return;
    const get = id => root.querySelector('#' + id);
    const examples = [
        {
            message: 'Can you change the phone number on my 500 flyers? I spotted a typo.',
            field: 'Order status',
            policy: '01 · Artwork changes',
            source: 'Artwork changes are free before printing. Once printing starts, a manager must approve a reprint and confirm the cost.',
            options: [
                ['Awaiting proof approval', 'Your flyers are still at the proof stage. Please reply with the correct number. We can update the proof at no charge before printing.', false],
                ['Printing started', 'Printing has started. A manager needs to check whether we can reprint the flyers and what it would cost.', true]
            ]
        },
        {
            message: 'My brother is near the shop. Can he pick up my posters for me today?',
            field: 'Pickup authorization',
            policy: '02 · Order collection',
            source: 'Only a named collector with matching photo ID may pick up a ready order. Staff must verify changes with the buyer.',
            options: [
                ['Brother listed on ready order', 'Yes, your brother is listed for pickup and the posters are ready. Please ask him to bring a matching photo ID.', false],
                ['Buyer only', 'Only you are listed for pickup. Our staff needs to verify the change with you before your brother can collect the posters.', true]
            ]
        },
        {
            message: 'Our event moved up. Can you guarantee my banners will be ready tomorrow?',
            field: 'Production schedule',
            policy: '03 · Rush requests',
            source: 'Only promise next-day pickup when production has confirmed a slot. Refer pending requests to the production lead.',
            options: [
                ['Awaiting confirmation', 'We still need to confirm a production slot for tomorrow. Please wait for confirmation before making the trip.', true],
                ['Tomorrow confirmed', 'The production team confirmed your banners will be ready tomorrow. Please wait for the pickup notice before coming in.', false]
            ]
        }
    ];
    const choices = root.querySelectorAll('[data-example]');
    const order = get('order');
    let example;
    let escalation;
    function draft() {
        const [, reply, review] = example.options[order.selectedIndex];
        escalation = review;
        get('draft').textContent = reply;
        get('decision').textContent = review ? 'Needs a person' : 'Ready for review';
        get('decision').classList.toggle('hold', review);
        get('review').textContent = review ? 'Flag for follow-up' : 'Approve draft';
        get('review').disabled = false;
        get('result').textContent = '';
    }
    function choose(index) {
        example = examples[index];
        choices.forEach((btn, i) => btn.setAttribute('aria-pressed', i === index));
        get('question').textContent = example.message;
        get('field').textContent = example.field;
        order.replaceChildren(...example.options.map(([label]) => new Option(label)));
        get('policy').textContent = example.policy;
        get('source').textContent = example.source;
        draft();
    }
    choices.forEach((btn, i) => btn.addEventListener('click', () => choose(i), {signal}));
    order.addEventListener('change', draft, {signal});
    get('review').addEventListener('click', () => {
        get('result').textContent = escalation ? 'Flagged in this demo. A staff member would take over.' : 'Approved in this demo. Nothing was sent.';
        get('review').disabled = true;
    }, {signal});
    choose(0);
    root.hidden = false;
};
