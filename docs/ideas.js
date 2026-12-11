import {ideaMarkdownToHtml} from './idea-markdown.js?v=idea-format-tools-v1';
const eventCategory = 'Vzdělávací akce';
const resourceCategory = 'Vzdělávací zdroj';
const eventFormats = new Set([eventCategory, 'Konference', 'Přednáška', 'Seminář', 'Workshop', 'Metodické setkání', 'Webinář']);
const datedEventFormats = new Set(['On-line zdroj', 'E-learning']);
const categoryOf = idea => eventFormats.has(idea.format) ||
  (datedEventFormats.has(idea.format) && idea.event_date) ? eventCategory : resourceCategory;

const storageKey = 'dvpp-demo-ideas';
const orderStorageKey = 'dvpp-demo-resource-order';
const documentIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 2h9l5 5v15H5V2Zm9 0v5h5M8 11h8M8 15h8M8 19h5"/></svg>';
const editIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m14 5 5 5"/></svg>';

export function createIdeasBoard({getAccount, getDb, loadRows, demo, esc, safeUrl, person, userIcon, calendarIcon, date, today, toast, richPrefix, cleanRichHtml, planActivity}) {
  const $ = id => document.getElementById(id);
  const section = $('ideas');
  const status = $('ideasStatus');
  const retry = $('retryIdeas');
  const cards = $('ideaCards');
  const showPast = $('showPastIdeas');
  const detail = $('ideaDetail');
  const detailContent = $('ideaDetailContent');
  const categories = [
    {label: eventCategory, toggle: $('showIdeaEvents'), style: 'event'},
    {label: resourceCategory, toggle: $('showIdeaResources'), style: 'resource'},
  ];
  const add = $('addIdea');
  const editor = $('ideaEditor');
  const form = $('ideaForm');
  const description = $('ideaDescription');
  const formatButtons = form.querySelectorAll('[data-idea-format], [data-idea-color]');
  const save = $('saveIdea');
  const deleteDialog = $('deleteIdeaDialog');
  const confirmDelete = $('confirmIdeaDelete');
  const deleteFromEditor = $('deleteIdeaFromEditor');

  let account = null;
  let rows = [];
  let editingId = null;
  let deletingId = null;
  let request = 0;
  let loading = false;
  let loadError = false;
  let busy = false;
  let descriptionRange = null;
  let activeCategory = eventCategory;
  let resourceOrder = [];
  let orderRevision = 0;
  let orderError = false;
  let orderSaving = false;
  let orderMessage = '';
  let draggingId = null;

  function renderDescription(value) {
    return value.startsWith(richPrefix) ? cleanRichHtml(value.slice(richPrefix.length)) : esc(value);
  }

  document.addEventListener('selectionchange', () => {
    const selection = window.getSelection();
    if (selection.rangeCount && description.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      descriptionRange = selection.getRangeAt(0).cloneRange();
    }
  });

  function restoreDescriptionSelection() {
    const selection = window.getSelection();
    const currentRange = selection.rangeCount && selection.getRangeAt(0);
    let range = currentRange && description.contains(currentRange.commonAncestorContainer)
      ? currentRange.cloneRange() : descriptionRange;
    if (!range || !description.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(description);
      range.collapse(false);
    }
    description.focus();
    selection.removeAllRanges();
    selection.addRange(range);
    return selection;
  }

  function insertDescriptionHtml(html) {
    restoreDescriptionSelection();
    document.execCommand('insertHTML', false, cleanRichHtml(html));
    const selection = window.getSelection();
    if (selection.rangeCount) descriptionRange = selection.getRangeAt(0).cloneRange();
    description.dispatchEvent(new Event('input', {bubbles: true}));
  }

  for (const button of formatButtons) {
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => {
      restoreDescriptionSelection();
      document.execCommand('styleWithCSS', false, false);
      if (button.dataset.ideaColor) {
        document.execCommand('foreColor', false, button.dataset.ideaColor);
      } else {
        document.execCommand(button.dataset.ideaFormat);
      }
    };
  }

  const linkDialog = $('ideaLinkDialog');
  const markdownDialog = $('ideaMarkdownDialog');
  $('ideaLinkButton').onmousedown = $('ideaMarkdownButton').onmousedown = event => event.preventDefault();
  $('ideaLinkButton').onclick = () => {
    const selection = restoreDescriptionSelection();
    descriptionRange = selection.getRangeAt(0).cloneRange();
    $('ideaLinkForm').reset();
    $('ideaLinkLabel').value = selection.toString();
    $('ideaLinkError').textContent = '';
    linkDialog.showModal();
  };
  $('ideaLinkForm').onsubmit = event => {
    event.preventDefault();
    const url = safeUrl($('ideaLinkUrl').value.trim());
    if (!url) {
      $('ideaLinkError').textContent = 'Zadejte odkaz začínající https:// nebo http://.';
      return;
    }
    const label = $('ideaLinkLabel').value.trim() || url;
    linkDialog.close();
    insertDescriptionHtml('<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>');
  };
  $('ideaMarkdownButton').onclick = () => {
    const selection = restoreDescriptionSelection();
    descriptionRange = selection.getRangeAt(0).cloneRange();
    $('ideaMarkdownForm').reset();
    markdownDialog.showModal();
  };
  $('ideaMarkdownForm').onsubmit = event => {
    event.preventDefault();
    const text = $('ideaMarkdownText').value;
    if (!text.trim()) return;
    const html = ideaMarkdownToHtml(text, esc, safeUrl);
    markdownDialog.close();
    // Keep imported Markdown blocks separate from surrounding editor text.
    insertDescriptionHtml(description.textContent.trim() ? '<br>' + html + '<br>' : html);
  };

  description.addEventListener('paste', event => {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  });
  description.addEventListener('drop', event => event.preventDefault());

  const authorName = id => id ? person(id) : 'Bývalý člen týmu';
  const readRows = () => demo ? JSON.parse(localStorage.getItem(storageKey) || '[]') : loadRows();
  const newestFirst = (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);

  function orderedResources() {
    const positions = new Map(resourceOrder.map((id, index) => [id, index]));
    return rows.filter(idea => categoryOf(idea) === resourceCategory).sort((a, b) => {
      const first = positions.get(a.id), second = positions.get(b.id);
      // New resources remain visible at the top until the next shared reorder.
      if (first === undefined || second === undefined) {
        if (first === undefined && second === undefined) return newestFirst(a, b);
        return first === undefined ? -1 : 1;
      }
      return first - second;
    });
  }

  async function readResourceOrder() {
    let result;
    if (demo) {
      result = JSON.parse(localStorage.getItem(orderStorageKey) || '{"resource_ids":[],"revision":0}');
    } else {
      const response = await getDb().from('dvpp_resource_order')
        .select('resource_ids, revision').eq('id', true).single();
      if (response.error) throw response.error;
      result = response.data;
    }
    if (!Array.isArray(result?.resource_ids) || !result.resource_ids.every(id => typeof id === 'string') ||
        !Number.isInteger(result.revision) || result.revision < 0) throw Error('Neplatné pořadí.');
    return {resource_ids: [...new Set(result.resource_ids)], revision: result.revision};
  }

  function canReorder() {
    return Boolean(account && activeCategory === resourceCategory && !loading && !loadError &&
      !orderError && !orderSaving && !busy);
  }

  function clearDrag() {
    draggingId = null;
    cards.querySelectorAll('[data-drop-side]').forEach(card => delete card.dataset.dropSide);
    cards.querySelector('.idea-card--dragging')?.classList.remove('idea-card--dragging');
  }

  async function saveResourceOrder(ids, focusId) {
    if (!canReorder()) return;
    const owner = account, generation = request;
    const previous = [...resourceOrder], revision = orderRevision;
    const current = () => account === owner && getAccount() === owner && request === generation;
    orderSaving = true;
    orderMessage = '';
    resourceOrder = ids;
    clearDrag();
    render();
    try {
      let saved;
      if (demo) {
        const latest = await readResourceOrder();
        if (latest.revision !== revision) throw Object.assign(Error(), {code: 'ORDER_CONFLICT'});
        saved = {resource_ids: ids, revision: revision + 1};
        localStorage.setItem(orderStorageKey, JSON.stringify(saved));
      } else {
        const result = await getDb().from('dvpp_resource_order')
          .update({resource_ids: ids, revision: revision + 1})
          .eq('id', true).eq('revision', revision)
          .select('resource_ids, revision').maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) throw Object.assign(Error(), {code: 'ORDER_CONFLICT'});
        saved = result.data;
      }
      if (!current()) return;
      resourceOrder = saved.resource_ids;
      orderRevision = saved.revision;
      orderMessage = 'Společné pořadí bylo uloženo.';
    } catch (error) {
      if (!current()) return;
      resourceOrder = previous;
      if (error.code === 'ORDER_CONFLICT') {
        try {
          const latest = await readResourceOrder();
          if (!current()) return;
          resourceOrder = latest.resource_ids;
          orderRevision = latest.revision;
          orderMessage = 'Pořadí mezitím změnil někdo jiný. Načteno aktuální pořadí; přesuňte kartu znovu.';
        } catch {
          if (!current()) return;
          orderError = true;
          orderMessage = 'Aktuální pořadí se nepodařilo načíst. Zkuste nástěnku načíst znovu.';
        }
      } else orderMessage = 'Pořadí se nepodařilo uložit. Původní pořadí bylo obnoveno; zkuste přesun znovu.';
      toast(orderMessage);
    } finally {
      if (current()) {
        orderSaving = false;
        render();
        if (!section.hidden && activeCategory === resourceCategory) {
          [...cards.querySelectorAll('[data-resource-id]')]
            .find(card => card.dataset.resourceId === focusId)?.querySelector('.idea-reorder')?.focus();
        }
      }
    }
  }

  function moveResource(id, targetId, after = false) {
    if (!canReorder() || id === targetId) return;
    const original = orderedResources().map(idea => idea.id);
    if (!original.includes(id) || !original.includes(targetId)) return;
    const next = original.filter(value => value !== id);
    next.splice(next.indexOf(targetId) + Number(after), 0, id);
    if (next.every((value, index) => value === original[index])) return;
    void saveResourceOrder(next, id);
  }

  cards.addEventListener('dragstart', event => {
    const handle = event.target.closest('.idea-reorder');
    if (!handle || !canReorder() || !event.dataTransfer) { event.preventDefault(); return; }
    draggingId = handle.closest('[data-resource-id]').dataset.resourceId;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-dvpp-resource', draggingId);
    event.dataTransfer.setData('text/plain', draggingId);
    handle.closest('.idea-card').classList.add('idea-card--dragging');
  });
  cards.addEventListener('dragover', event => {
    const target = event.target.closest('[data-resource-id]');
    if (!draggingId || !canReorder() || !target || target.dataset.resourceId === draggingId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    cards.querySelectorAll('[data-drop-side]').forEach(card => delete card.dataset.dropSide);
    const rect = target.getBoundingClientRect();
    target.dataset.dropSide = event.clientX >= rect.left + rect.width / 2 ? 'after' : 'before';
  });
  cards.addEventListener('drop', event => {
    const target = event.target.closest('[data-resource-id]');
    if (!draggingId || !canReorder() || !target) { clearDrag(); return; }
    event.preventDefault();
    const id = draggingId, targetId = target.dataset.resourceId;
    const rect = target.getBoundingClientRect();
    const after = event.clientX >= rect.left + rect.width / 2;
    clearDrag();
    moveResource(id, targetId, after);
  });
  cards.addEventListener('dragend', clearDrag);
  cards.addEventListener('keydown', event => {
    const handle = event.target.closest('.idea-reorder');
    if (!handle || !canReorder()) return;
    const offsets = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1};
    if (!(event.key in offsets)) return;
    event.preventDefault();
    const id = handle.closest('[data-resource-id]').dataset.resourceId;
    const ids = orderedResources().map(idea => idea.id);
    const index = ids.indexOf(id);
    const target = index + offsets[event.key];
    if (target >= 0 && target < ids.length) moveResource(id, ids[target], target > index);
  });
  window.addEventListener('storage', event => {
    if (demo && event.key === orderStorageKey && account && !busy && !orderSaving && !section.hidden) void load();
  });
  window.addEventListener('focus', () => {
    if (account && activeCategory === resourceCategory && !section.hidden && !busy && !orderSaving && !loading) void load();
  });

  const earliestEventFirst = (a, b) =>
    (a.event_date || '9999-12-31').localeCompare(b.event_date || '9999-12-31') ||
    Number(!a.event_date) - Number(!b.event_date) || newestFirst(a, b);

  // Reuse the equal card height: shorter headings leave room for more description.
  function fitDescriptionPreviews() {
    if (cards.hidden || section.hidden) return;
    const previews = [...cards.querySelectorAll('.idea-description--preview')];
    for (const preview of previews) preview.style.webkitLineClamp = '4';
    const limits = previews.map(preview => {
      const footer = preview.closest('.idea-card').querySelector('.cardfoot');
      const available = parseFloat(getComputedStyle(footer).marginTop) || 0;
      const style = getComputedStyle(preview);
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
      return Math.max(4, Math.floor((preview.getBoundingClientRect().height + available) / lineHeight));
    });
    previews.forEach((preview, index) => { preview.style.webkitLineClamp = String(limits[index]); });
  }
  let previewWidth = 0;
  let previewFrame = 0;
  const previewObserver = new ResizeObserver(entries => {
    const width = entries[0].contentRect.width;
    if (!width || Math.abs(width - previewWidth) < 0.5) return;
    previewWidth = width;
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(fitDescriptionPreviews);
  });
  previewObserver.observe(cards);
  document.fonts?.ready.then(fitDescriptionPreviews);

  async function exportRows() {
    const owner = getAccount();
    if (!owner) return [];
    const result = await readRows();
    if (getAccount() !== owner) return [];
    const text = document.createElement('template');
    return result.sort(newestFirst).map(idea => {
      text.innerHTML = renderDescription(idea.description)
        .replace(/(?:<\/?(?:div|p|li)>)+/g, '\n')
        .replaceAll('<br>', '\n');
      return [
        idea.title, idea.event_date, authorName(idea.author_id), idea.format,
        '', idea.url, text.content.textContent.trim(), '', '', '', '', 'Nástěnka inspirací',
      ];
    });
  }

  function render() {
    add.disabled = !account || loading || loadError || orderSaving;
    retry.hidden = !loadError && !(orderError && activeCategory === resourceCategory);
    const day = today();
    const isEvents = activeCategory === eventCategory;
    $('resourceOrderStatus').hidden = isEvents || !account || loading || loadError;
    $('resourceOrderStatus').textContent = orderSaving ? 'Ukládání společného pořadí…' : orderError
      ? 'Společné pořadí se nepodařilo načíst. Zkuste nástěnku načíst znovu.'
      : orderMessage || 'Pořadí zdrojů je společné. Karty přesunete tažením za úchyt nebo šipkami na klávesnici.';
    showPast.disabled = add.disabled;
    $('ideaPastFilter').hidden = !isEvents;
    for (const {toggle, label} of categories) {
      toggle.disabled = add.disabled;
      toggle.classList.toggle('selected', label === activeCategory);
      toggle.setAttribute('aria-pressed', String(label === activeCategory));
    }
    const category = categories.find(category => category.label === activeCategory);
    const matching = rows.filter(idea => categoryOf(idea) === activeCategory &&
      (showPast.checked || !isEvents || !idea.event_date || idea.event_date >= day));
    status.textContent = '';
    if (!account) status.textContent = 'Inspirace jsou dostupné členům týmu DVPP.';
    else if (loading) status.textContent = 'Načítání příspěvků…';
    else if (loadError) status.textContent = 'Příspěvky se nepodařilo načíst.';
    else if (!matching.length) status.textContent = isEvents
      ? 'Zatím tu nejsou žádné vzdělávací akce pro tento výběr.'
      : 'Zatím tu nejsou žádné vzdělávací zdroje.';
    cards.hidden = Boolean(status.textContent);
    const renderGrid = (list, eventGrid = false) => '<div class="idea-cards' +
      (eventGrid ? ' idea-cards--events' : '') + '">' +
      list.map(idea => renderCard(idea, category, day)).join('') + '</div>';
    if (cards.hidden) cards.innerHTML = '';
    else if (isEvents) {
      matching.sort(earliestEventFirst);
      const dated = matching.filter(idea => idea.event_date);
      const undated = matching.filter(idea => !idea.event_date);
      cards.innerHTML = (dated.length ? '<section class="idea-board-section" aria-labelledby="datedIdeasTitle"><h3 id="datedIdeasTitle" class="idea-board-heading">' +
        (showPast.checked ? 'Akce s termínem' : 'Nadcházející akce') + '</h3>' + renderGrid(dated, true) + '</section>' : '') +
        (undated.length ? '<section class="idea-board-section" aria-labelledby="undatedIdeasTitle"><h3 id="undatedIdeasTitle" class="idea-board-heading">Bez termínu</h3>' +
        renderGrid(undated, true) + '</section>' : '');
    } else cards.innerHTML = renderGrid(orderedResources());
    fitDescriptionPreviews();
  }

  function renderCategory(label) {
    const isEvent = label === eventCategory;
    return `<p class="card-format idea-category idea-category--${isEvent ? 'event' : 'resource'}">${isEvent ? userIcon : documentIcon}<span>${label}</span></p>`;
  }

  function renderCard(idea, category, day) {
    const eventDate = category.label === eventCategory ? idea.event_date : null;
    const elapsed = Boolean(eventDate && eventDate < day);
    const title = esc(idea.title);
    const isResource = category.label === resourceCategory;
    const reorderable = canReorder();
    const heading = `<button type="button" class="idea-title-button" data-detail-idea="${esc(idea.id)}" aria-label="Zobrazit popis: ${title}" aria-haspopup="dialog" aria-controls="ideaDetail">${title}</button>`;
    return `<article class="card idea-card${elapsed ? ' idea-card--elapsed' : ''}${isResource ? ' idea-card--reorderable' : ''}"${isResource ? ' data-resource-id="' + esc(idea.id) + '"' : ''}>
      ${isResource ? `<button type="button" class="idea-reorder" draggable="${reorderable}" ${reorderable ? '' : 'disabled'} aria-label="Přesunout kartu: ${title}" aria-describedby="resourceOrderStatus" title="Přetáhnout pro změnu pořadí; klávesnicí použijte šipky"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="8" cy="5" r="1.5"/><circle cx="16" cy="5" r="1.5"/><circle cx="8" cy="12" r="1.5"/><circle cx="16" cy="12" r="1.5"/><circle cx="8" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/></svg></button>` : ''}
      <h3>${heading}</h3>
      ${renderCategory(category.label)}
      ${eventDate ? `<time class="meta-item idea-date" datetime="${esc(eventDate)}">${calendarIcon}<span>${esc(date(eventDate))}</span>${elapsed ? '<span class="idea-elapsed">proběhlo</span>' : ''}</time>` : ''}
      <div class="idea-description idea-description--preview">${renderDescription(idea.description)}</div>
      <div class="cardfoot"><div class="cardactions">
          <button type="button" data-edit-idea="${esc(idea.id)}" aria-label="Upravit příspěvek" title="Upravit příspěvek">${editIcon}</button>
      </div>
      ${category.label === resourceCategory ? `<button type="button" class="idea-plan idea-take" data-plan-idea="${esc(idea.id)}" aria-label="Převzít do aktivit: ${title}" title="Přidat tento vzdělávací zdroj do mé nástěnky">+ Převzít</button>` : !elapsed ? `<button type="button" class="idea-plan" data-plan-idea="${esc(idea.id)}" aria-label="Převzít do aktivit: ${title}" title="Přidat tuto vzdělávací aktivitu do mé nástěnky">＋ Převzít</button>` : ''}
      </div>
    </article>`;
  }

  async function load() {
    if (orderSaving) return;
    clearDrag();
    const revision = ++request;
    const owner = account;
    loading = true;
    loadError = false;
    orderMessage = '';
    render();
    const [content, order] = await Promise.allSettled([Promise.resolve().then(readRows), readResourceOrder()]);
    if (revision !== request || getAccount() !== owner) return;
    if (content.status === 'fulfilled') rows = content.value;
    else { rows = []; loadError = true; }
    orderError = order.status !== 'fulfilled';
    if (!orderError) {
      resourceOrder = order.value.resource_ids;
      orderRevision = order.value.revision;
    }
    loading = false;
    render();
  }

  function show(visible) {
    const opening = visible && section.hidden;
    if (!visible) clearDrag();
    section.hidden = !visible;
    $('activityFilters').hidden = visible;
    $('addButton').hidden = visible;
    add.hidden = !visible;
    const nextAccount = getAccount();
    const accountChanged = account !== nextAccount;
    if (accountChanged) {
      account = nextAccount;
      request++;
      rows = [];
      loading = false;
      loadError = false;
      editingId = null;
      deletingId = null;
      form.reset();
      activeCategory = eventCategory;
      clearDrag();
      resourceOrder = [];
      orderRevision = 0;
      orderSaving = false;
      orderError = false;
      orderMessage = '';
      showPast.checked = false;
      detail.close();
      detailContent.replaceChildren();
        cards.replaceChildren();
      description.replaceChildren();
      descriptionRange = null;
      $('deleteIdeaName').textContent = '';
    }
    if (!visible) return;
    if (account && (opening || accountChanged) && !busy && !orderSaving) void load();
    else render();
  }

  function openEditor(idea) {
    if (!account || busy || loading || orderSaving) return;
    form.reset();
    description.innerHTML = idea ? renderDescription(idea.description) : '';
    descriptionRange = null;
    form.elements.format.value = activeCategory;
    editingId = idea?.id ?? null;
    deleteFromEditor.hidden = !idea;
    $('ideaError').textContent = '';
    $('ideaEditorTitle').textContent = idea ? 'Upravit příspěvek' : 'Přidat inspiraci na nástěnku';
    if (idea) {
      for (const field of ['title', 'url']) form.elements[field].value = idea[field];
      form.elements.format.value = categoryOf(idea);
      form.elements.event_date.value = idea.event_date ?? '';
    }
    syncEventDate();
    editor.showModal();
  }

  function setBusy(value) {
    busy = value;
    form.inert = value;
    save.disabled = value;
    confirmDelete.disabled = value;
    for (const handle of cards.querySelectorAll('.idea-reorder')) {
      handle.disabled = !canReorder();
      handle.draggable = canReorder();
    }
  }

  for (const dialog of [editor, deleteDialog]) {
    dialog.addEventListener('cancel', event => {
      if (busy) event.preventDefault();
    });
    dialog.addEventListener('click', event => {
      if (busy && event.target.closest('[data-close]')) event.stopPropagation();
    });
  }

  function syncEventDate() {
    form.elements.event_date.disabled = form.elements.format.value !== eventCategory;
  }

  form.elements.format.onchange = syncEventDate;
  for (const {toggle, label} of categories) toggle.onclick = () => {
    clearDrag();
    activeCategory = label;
    render();
  };
  showPast.onchange = render;
  retry.onclick = () => { if (account && !busy) void load(); };
  add.onclick = () => openEditor();
  cards.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !account || busy || loading || orderSaving) return;
    const idea = rows.find(row => row.id === (button.dataset.detailIdea ?? button.dataset.planIdea ?? button.dataset.editIdea));
    if (!idea) return;
    if (button.dataset.detailIdea) {
      const url = safeUrl(idea.url);
      const eventDate = categoryOf(idea) === eventCategory && idea.event_date;
      detailContent.innerHTML = `<div class="dialoghead"><h2 id="ideaDetailTitle">${esc(idea.title)}</h2><button type="button" class="close" data-close="ideaDetail" aria-label="Zavřít">×</button></div>
        ${renderCategory(categoryOf(idea))}
        ${eventDate ? `<p class="idea-detail-date">${esc(date(eventDate))}${eventDate < today() ? ' · proběhlo' : ''}</p>` : ''}
        <div class="idea-description">${renderDescription(idea.description)}</div>
        <p class="idea-detail-author">${userIcon}<span>Vložil(a): ${esc(authorName(idea.author_id))}</span></p>
        ${url ? `<a class="primary idea-source-button" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Otevřít web</a>` : ''}`;
      detail.showModal();
    } else if (button.dataset.planIdea) {
      if (categoryOf(idea) === eventCategory && idea.event_date && idea.event_date < today()) return;
      const text = document.createElement('template');
      text.innerHTML = renderDescription(idea.description)
        .replace(/(?:<\/?(?:div|p|li)>)+/g, '\n').replaceAll('<br>', '\n');
      planActivity({
        title: idea.title,
        activity_date: categoryOf(idea) === eventCategory ? idea.event_date || '' : '',
        format: idea.format === resourceCategory ? 'On-line zdroj' : idea.format,
        description: text.content.textContent.trim(),
        url: safeUrl(idea.url),
      });
    } else if (button.dataset.editIdea) openEditor(idea);
  });

  deleteFromEditor.onclick = () => {
    if (!account || busy || loading || !editingId) return;
    const idea = rows.find(row => row.id === editingId);
    if (!idea) return;
    deletingId = idea.id;
    $('deleteIdeaName').textContent = idea.title;
    $('deleteIdeaError').textContent = '';
    deleteDialog.showModal();
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (!account || busy) return;
    const owner = account;
    const id = editingId;
    const data = new FormData(form);
    const payload = Object.fromEntries(['title', 'format', 'url'].map(field => [field, data.get(field).trim()]));
    const selectedCategory = payload.format;
    const error = $('ideaError');
    if (![eventCategory, resourceCategory].includes(selectedCategory)) {
      error.textContent = 'Vyberte kategorii inspirace.';
      return;
    }
    const original = rows.find(idea => idea.id === id);
    const sameCategory = original && categoryOf(original) === selectedCategory;
    payload.event_date = selectedCategory === eventCategory
      ? data.get('event_date') || null
      : sameCategory ? original.event_date ?? null : null;
    if (sameCategory && categoryOf({...payload, format: original.format}) === selectedCategory) {
      payload.format = original.format;
    }
    const plainDescription = description.innerText.trim();
    if (!payload.title || !plainDescription || (payload.url && !safeUrl(payload.url))) {
      error.textContent = 'Vyplňte název a popis. Odkaz musí začínat https:// nebo http://.';
      return;
    }
    const formatted = description.querySelector('b, strong, i, em, u, ul, ol, li, a, span[style], font[color]');
    payload.description = formatted || plainDescription.startsWith(richPrefix)
      ? richPrefix + cleanRichHtml(description.innerHTML)
      : plainDescription;
    if (Array.from(payload.description).length > 10000) {
      error.textContent = 'Popis je příliš dlouhý. Zkraťte text nebo uberte formátování.';
      return;
    }
    error.textContent = '';
    setBusy(true);
    try {
      let saved;
      if (demo) {
        saved = id
          ? {...rows.find(idea => idea.id === id), ...payload}
          : {...payload, id: crypto.randomUUID(), author_id: owner, created_at: new Date().toISOString()};
        localStorage.setItem(storageKey, JSON.stringify([...rows.filter(idea => idea.id !== id), saved]));
      } else {
        const table = getDb().from('dvpp_ideas');
        const query = id ? table.update(payload).eq('id', id) : table.insert(payload);
        const result = await query.select().single();
        if (result.error) throw result.error;
        saved = result.data;
      }
      if (getAccount() !== owner) return;
      rows = [...rows.filter(idea => idea.id !== saved.id), saved];
      activeCategory = categoryOf(saved);
      editor.close();
      render();
      toast('Příspěvek byl uložen.');
    } catch {
      if (getAccount() === owner) error.textContent = 'Příspěvek se nepodařilo uložit. Zkuste to znovu.';
    } finally {
      setBusy(false);
    }
  };

  confirmDelete.onclick = async () => {
    if (!account || !deletingId || busy) return;
    const owner = account;
    const id = deletingId;
    const error = $('deleteIdeaError');
    error.textContent = '';
    setBusy(true);
    try {
      if (demo) localStorage.setItem(storageKey, JSON.stringify(rows.filter(idea => idea.id !== id)));
      else {
        const result = await getDb().from('dvpp_ideas').delete().eq('id', id).select('id');
        if (result.error) throw result.error;
      }
      if (getAccount() !== owner) return;
      rows = rows.filter(idea => idea.id !== id);
      deleteDialog.close();
      editor.close();
      editingId = null;
      render();
      toast('Příspěvek byl smazán.');
    } catch {
      if (getAccount() === owner) error.textContent = 'Příspěvek se nepodařilo smazat. Zkuste to znovu.';
    } finally {
      setBusy(false);
    }
  };

  return {show, exportRows};
}
