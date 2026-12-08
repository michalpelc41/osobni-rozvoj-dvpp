// Convert the Markdown formats supported by the inspiration editor into safe HTML.
export function ideaMarkdownToHtml(markdown, esc, safeUrl) {
  function inline(text) {
    const pattern = /\\([\\`*_[\]()])|!\[([^\]]*)\]\([^)]+\)|\[([^\]]+)\]\(([^)\s]+)\)|(\*\*|__)(.+?)\5|(\*|_)([^*_\n]+)\7|`([^`]+)`/g;
    let html = '', last = 0;
    for (const match of text.matchAll(pattern)) {
      html += esc(text.slice(last, match.index));
      if (match[1]) html += esc(match[1]);
      else if (match[2] !== undefined) html += esc(match[2]);
      else if (match[3] !== undefined) {
        const url = safeUrl(match[4]);
        html += url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + inline(match[3]) + '</a>' : inline(match[3]);
      } else if (match[5]) html += '<strong>' + inline(match[6]) + '</strong>';
      else if (match[7]) html += '<em>' + esc(match[8]) + '</em>';
      else html += esc(match[9]);
      last = match.index + match[0].length;
    }
    return html + esc(text.slice(last));
  }
  const lines = String(markdown).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const item = line => /^(\s*)([-+*]|\d+[.)])\s+(.+)$/.exec(line);
  let index = 0;
  function list(indent) {
    const ordered = /^\d/.test(item(lines[index])[2]);
    const tag = ordered ? 'ol' : 'ul';
    let html = '<' + tag + '>';
    while (index < lines.length) {
      const match = item(lines[index]);
      if (!match || match[1].length !== indent || /^\d/.test(match[2]) !== ordered) break;
      html += '<li>' + inline(match[3]); index++;
      while (index < lines.length && lines[index].trim()) {
        const next = item(lines[index]);
        if (next) {
          if (next[1].length > indent) { html += list(next[1].length); continue; }
          break;
        }
        if (lines[index].search(/\S/) <= indent) break;
        html += '<br>' + inline(lines[index].trim()); index++;
      }
      html += '</li>';
      if (!lines[index]?.trim() && item(lines[index + 1] || '')?.[1].length === indent) index++;
    }
    return html + '</' + tag + '>';
  }
  let html = '';
  while (index < lines.length) {
    if (!lines[index].trim()) { index++; continue; }
    const match = item(lines[index]);
    if (match) { html += list(match[1].length); continue; }
    const heading = /^#{1,6}\s+(.+?)(?:\s+#+)?$/.exec(lines[index]);
    if (heading) { html += '<p><strong>' + inline(heading[1]) + '</strong></p>'; index++; continue; }
    const paragraph = [];
    while (index < lines.length && lines[index].trim() && !item(lines[index]) && !/^#{1,6}\s/.test(lines[index])) {
      paragraph.push(inline(lines[index])); index++;
    }
    html += '<p>' + paragraph.join('<br>') + '</p>';
  }
  return html;
}
