const projectMenu = document.querySelector('#project-menu');
document.addEventListener('click', event => {
    if (!projectMenu.contains(event.target) || event.target.closest('a')) projectMenu.open = false;
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && projectMenu.open) {
        projectMenu.open = false;
        projectMenu.querySelector('summary').focus();
    }
});

async function loadDirectory() {
    const response = await fetch('/catalog/repositories.json');
    if (!response.ok) throw new Error('Repository snapshot unavailable');
    const { projects, date } = await response.json();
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
        article.append(element('small', project.group), title);
        if (project.description) article.append(element('p', project.description));
        if (project.note) article.append(element('p', project.note));
        const tags = document.createElement('div');
        tags.className = 'repo-tags';
        for (const tag of [project.language, ...project.tags].filter(Boolean)) {
            tags.append(element('span', tag));
        }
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
loadDirectory().catch(error => console.warn(error.message));
