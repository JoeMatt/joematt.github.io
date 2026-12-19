// GitHub linguist colors for the languages in the snapshot.
const languageColors = {
    'C': '#555555', 'C++': '#f34b7d', 'C#': '#178600', 'Swift': '#F05138', 'Objective-C': '#438eff',
    'Objective-C++': '#6866fb', 'Python': '#3572A5', 'Ruby': '#701516', 'Perl': '#0298c3',
    'JavaScript': '#f1e05a', 'TypeScript': '#3178c6', 'HTML': '#e34c26', 'CSS': '#663399',
    'Shell': '#89e051', 'Max': '#c4a79c', 'Rust': '#dea584', 'Go': '#00ADD8', 'Assembly': '#6E4C13',
    'Makefile': '#427819', 'Metal': '#8f14e9', 'Java': '#b07219', 'Kotlin': '#A97BFF', 'Lua': '#000080'
};

async function loadDirectory(signal) {
    if (!document.querySelector('#repo-results')) return;
    const response = await fetch('/catalog/repositories.json', { signal });
    if (!response.ok) throw new Error('Repository snapshot unavailable');
    const { projects, date } = await response.json();
    if (signal.aborted) return;
    const query = document.querySelector('#repo-query');
    const group = document.querySelector('#repo-group');
    const language = document.querySelector('#repo-language');
    const sort = document.querySelector('#repo-sort');
    const more = document.querySelector('#repo-more');
    const results = document.querySelector('#repo-results');
    const pageSize = 12;
    let limit = pageSize;

    for (const [select, key] of [[group, 'group'], [language, 'language']]) {
        const values = new Set(projects.map(project => project[key]).filter(Boolean));
        for (const value of [...values].sort()) select.add(new Option(value, value));
    }

    const starCount = projects.reduce((total, project) => total + (project.stars || 0), 0);
    document.querySelector('#repo-summary').textContent = projects.length + ' projects across ' +
        (language.options.length - 1) + ' languages, with ' + starCount.toLocaleString() +
        ' stars across the listed repositories.';

    function element(tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
    }

    function card(project) {
        const article = document.createElement('article');
        const title = element('h4', '');
        const target = project.repo && 'https://github.com/' + project.repo;
        const link = element('a', project.name);
        link.href = project.website || target;
        title.append(link);
        const head = document.createElement('div');
        head.className = 'repo-head';
        const owner = project.repo && project.repo.split('/')[0];
        const iconSrc = project.icon || (owner && 'https://github.com/' + owner + '.png?size=80');
        if (iconSrc) {
            const icon = document.createElement('img');
            icon.className = 'repo-icon';
            icon.src = iconSrc;
            icon.alt = '';
            icon.loading = 'lazy';
            icon.width = icon.height = 40;
            head.append(icon);
        }
        const label = document.createElement('div');
        label.append(element('small', project.group), title);
        head.append(label);
        article.append(head);
        if (project.description) article.append(element('p', project.description));
        if (project.note) article.append(element('p', project.note));
        const tags = document.createElement('div');
        tags.className = 'repo-tags';
        if (project.language) {
            const lang = element('span', project.language);
            lang.className = 'repo-lang';
            lang.style.setProperty('--lang', languageColors[project.language] || 'var(--text-muted)');
            tags.append(lang);
        }
        for (const tag of project.tags.slice(0, 6)) tags.append(element('span', '#' + tag));
        article.append(tags);
        if (target) {
            const source = element('a', project.repo);
            source.href = target;
            article.append(element('small', project.stars.toLocaleString() + ' stars · ' +
                project.forks.toLocaleString() + ' forks · Pushed ' + project.updated), source);
        }
        return article;
    }

    function render() {
        const words = query.value.toLowerCase().trim().split(/\s+/);
        const matches = projects.filter(project => {
            if (group.value && group.value !== project.group) return false;
            if (language.value && language.value !== project.language) return false;
            const fields = [project.name, project.repo, project.description, project.group,
                project.language, ...project.tags].join(' ').toLowerCase();
            return words.every(word => fields.includes(word));
        });
        if (sort.value === 'updated') matches.sort((a,b) => (b.updated || '').localeCompare(a.updated || ''));
        if (['stars','forks'].includes(sort.value)) matches.sort((a,b) => (b[sort.value] || 0) - (a[sort.value] || 0));
        const visible = matches.slice(0, limit);
        results.replaceChildren(...visible.map(card));
        document.querySelector('#repo-count').textContent = matches.length
            ? 'Showing ' + visible.length + ' of ' + matches.length + ' projects · GitHub data from ' + date
            : 'No matching repositories. Try a different search or filter.';
        more.hidden = visible.length >= matches.length;
    }
    for (const field of [query, group, language, sort]) {
        field.addEventListener('input', () => { limit = pageSize; render(); });
    }
    more.addEventListener('click', () => {
        const previous = results.children.length;
        limit += pageSize;
        render();
        results.children[previous]?.querySelector('a').focus();
    });
    render();
    document.querySelector('#repo-directory').hidden = false;
    document.querySelector('#repo-fallback').hidden = true;
}
// The shared shell (/js/shell.js) calls this each time the home page is shown.
(window.__pages || (window.__pages = {})).directory = function (signal) {
    const drawer = document.getElementById('drawer-opensource');
    function loadWhenOpen() {
        if (drawer && !drawer.open) return;
        drawer?.removeEventListener('toggle', loadWhenOpen);
        loadDirectory(signal).catch(error => {
            if (!signal.aborted) console.warn(error.message);
        });
    }
    // Mounted after home.js has applied the visitor’s drawer preferences.
    drawer?.addEventListener('toggle', loadWhenOpen, { signal });
    loadWhenOpen();
};
