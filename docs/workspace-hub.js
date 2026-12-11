// Add future sections here, then provide their view container when available.
export const workspaceSections = [
  {
    id: 'development',
    title: 'Osobní rozvoj DVPP',
    description: 'Plánování rozvojových aktivit, inspirace a reflexe našeho profesního rozvoje.',
    subtitle: 'Společný prostor pro plánování, sdílení a reflexi',
    view: 'developmentApp',
    available: true,
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V4m0 16h16M8 15l4-4 3 2 5-7m-5 0h5v5"/></svg>',
  },
  {
    id: 'meetings',
    title: 'Porady DVPP',
    description: 'Prostor pro společné porady týmu DVPP.',
    available: false,
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3h16v12H9l-5 4V3Z"/><path d="M8 7h8M8 11h5"/></svg>',
  },
];

export function createWorkspaceHub({onChange, esc, sections = workspaceSections}) {
  const hub = document.getElementById('workspaceHub');
  const grid = document.getElementById('workspaceCards');
  const back = document.getElementById('workspaceNavigation');
  const nav = document.querySelector('.header-nav');
  const heading = document.querySelector('header .brand-copy h1');
  const subtitle = document.querySelector('header .brand-copy p');
  const footer = document.getElementById('siteFooterLabel');
  let owner = null;
  let current = null;
  let signedIn = false;

  grid.innerHTML = sections.map(section => {
    const tag = section.available ? 'button' : 'article';
    const attributes = section.available
      ? 'type="button" data-workspace="' + esc(section.id) + '"'
      : 'data-workspace-coming="' + esc(section.id) + '"';
    return '<' + tag + ' class="workspace-card' + (section.available ? '' : ' workspace-card--coming') +
      '" ' + attributes + ' aria-labelledby="workspace-title-' + esc(section.id) +
      '" aria-describedby="workspace-description-' + esc(section.id) + '">' +
      '<span class="workspace-icon">' + section.icon + '</span>' +
      '<span class="workspace-card-title" id="workspace-title-' + esc(section.id) + '">' + esc(section.title) + '</span>' +
      '<span class="workspace-card-description" id="workspace-description-' + esc(section.id) + '">' + esc(section.description) + '</span>' +
      (section.available
        ? '<span class="workspace-card-action">Otevřít sekci <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></span>'
        : '<span class="workspace-card-state">Připravujeme</span>') +
      '</' + tag + '>';
  }).join('');

  function select(id) {
    if (!signedIn || (id && !sections.some(section => section.id === id && section.available && document.getElementById(section.view)))) return;
    current = id;
    onChange();
    const selected = sections.find(section => section.id === id);
    const target = selected?.view ? document.getElementById(selected.view)?.querySelector('[tabindex="-1"], h2') : document.getElementById('hubTitle');
    target?.focus({preventScroll: true});
  }
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-workspace]');
    if (button && grid.contains(button)) select(button.dataset.workspace);
  });
  document.getElementById('backToHub').onclick = () => select(null);

  function sync(accountId, authenticated) {
    signedIn = Boolean(accountId && authenticated);
    if (!signedIn || owner !== accountId) current = null;
    owner = signedIn ? accountId : null;
    const selected = signedIn ? sections.find(section => section.id === current && section.available) : null;
    hub.hidden = !signedIn || Boolean(selected);
    back.hidden = !selected;
    document.getElementById('updated').hidden = !selected;
    nav.hidden = selected?.id !== 'development';
    for (const section of sections) {
      const view = section.view && document.getElementById(section.view);
      if (view) view.hidden = selected?.id !== section.id;
    }
    heading.textContent = selected?.title || 'Týmový prostor DVPP';
    subtitle.textContent = selected?.subtitle || 'Společný prostor pro rozvoj a spolupráci';
    footer.textContent = selected ? 'KCV · ' + selected.title : 'KCV · Týmový prostor DVPP';
    document.title = selected ? 'KCV · ' + selected.title : 'KCV · Týmový prostor DVPP';
  }

  return {sync, isCurrent: id => signedIn && current === id};
}
