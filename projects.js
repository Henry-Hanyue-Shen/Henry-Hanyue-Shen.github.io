// Edit projects-data.js for content. All supplied text is rendered without HTML.
// Renders one timeline row per project on a shared time axis, grouped by area.
// Selecting a row shows the project's summary and dated milestones below.
(() => {
  const container = document.getElementById('projects-content');
  const projects = Array.isArray(window.PROFILE_PROJECTS) ? window.PROFILE_PROJECTS : [];
  if (!container || !projects.length) return;

  const KINDS = {
    start: 'Start',
    submitted: 'Submitted',
    accepted: 'Accepted',
    preprint: 'Preprint',
    release: 'Code, model or data',
    presented: 'Presented or published',
    scheduled: 'Scheduled'
  };
  const hasText = value => typeof value === 'string' && value.trim().length > 0;
  const toTime = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(value)) return NaN;
    return Date.parse(`${value.length === 7 ? `${value}-01` : value}T00:00:00Z`);
  };
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const safeLink = (url, label) => {
    if (!hasText(url) || !hasText(label)) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      const link = el('a', '', label.trim());
      link.href = parsed.href;
      return link;
    } catch { return null; }
  };
  const withLinks = (text, links, className) => {
    const p = el('p', className, text.trim());
    for (const ref of Array.isArray(links) ? links : []) {
      const link = ref && safeLink(ref.url, ref.text);
      if (!link) continue;
      for (const node of Array.from(p.childNodes)) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const at = node.textContent.indexOf(ref.text);
        if (at < 0) continue;
        node.replaceWith(node.textContent.slice(0, at), link, node.textContent.slice(at + ref.text.length));
        break;
      }
    }
    return p;
  };
  const marker = kind => {
    const span = el('span', `pm pm-${KINDS[kind] ? kind : 'start'}`);
    span.setAttribute('aria-hidden', 'true');
    if (kind === 'preprint') span.innerHTML = '<svg viewBox="0 0 12 12"><polygon points="6,1 11,10.5 1,10.5"/></svg>';
    return span;
  };
  const formatDate = value => {
    const [y, m, d] = value.split('-').map(Number);
    const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en', { month: 'short', timeZone: 'UTC' });
    return d ? `${month} ${d}, ${y}` : `${month} ${y}`;
  };

  // Clean the data once: valid milestones only, in date order.
  const rows = projects.filter(p => p && hasText(p.title)).map((p, index) => ({
    ...p,
    index,
    milestones: (Array.isArray(p.milestones) ? p.milestones : [])
      .filter(m => m && hasText(m.text) && !Number.isNaN(toTime(m.date)))
      .sort((a, b) => toTime(a.date) - toTime(b.date))
  })).filter(p => p.milestones.length);

  const now = Date.now();
  const allTimes = rows.flatMap(p => p.milestones.map(m => toTime(m.date)));
  const startSetting = toTime(window.PROFILE_PROJECTS_START || '');
  const from = new Date(Math.min(Number.isNaN(startSetting) ? Infinity : startSetting, ...allTimes));
  from.setUTCDate(1);
  const to = new Date(Math.max(now, ...allTimes));
  to.setUTCMonth(to.getUTCMonth() + 1, 1);
  const span = to - from.getTime();
  const pos = time => `${Math.min(100, Math.max(0, ((time - from.getTime()) / span) * 100))}%`;

  // Legend.
  const legend = el('ul', 'proj-legend');
  legend.setAttribute('aria-label', 'Milestone types');
  for (const kind of Object.keys(KINDS)) {
    const item = el('li');
    item.append(marker(kind), KINDS[kind]);
    legend.append(item);
  }

  // Chart: axis row, then area headings and one row per project.
  const chart = el('div', 'proj-chart');
  const axis = el('div', 'proj-row proj-axis');
  axis.append(el('span', 'proj-label'));
  const axisLane = el('div', 'proj-lane');
  const months = [];
  for (const d = new Date(from); d < to; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(new Date(d));
  months.forEach(month => {
    const tick = el('span', 'proj-tick');
    tick.style.left = pos(month.getTime());
    const m = month.getUTCMonth();
    if (m % 3 === 0) {
      tick.classList.add('is-quarter');
      tick.append(el('span', 'proj-tick-label', m === 0 ? String(month.getUTCFullYear()) : month.toLocaleString('en', { month: 'short', timeZone: 'UTC' })));
    }
    axisLane.append(tick);
  });
  axis.append(axisLane);
  chart.append(axis);

  const detail = el('div', 'proj-detail');
  detail.setAttribute('aria-live', 'polite');
  const buttons = [];

  function select(project, focus) {
    buttons.forEach(b => {
      const active = Number(b.dataset.index) === project.index;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    detail.replaceChildren();
    const head = el('div', 'proj-detail-head');
    head.append(el('span', 'proj-area', project.area || ''), el('h3', '', project.title.trim()));
    detail.append(head);
    if (hasText(project.summary)) detail.append(el('p', 'proj-summary', project.summary.trim()));
    if (hasText(project.people)) detail.append(withLinks(project.people, project.peopleLinks, 'proj-people'));
    const list = el('ol', 'proj-milestones');
    for (const m of project.milestones) {
      const item = el('li', toTime(m.date) > now ? 'is-future' : '');
      const date = el('time', 'proj-date', formatDate(m.date));
      date.dateTime = m.date;
      const label = el('span', 'proj-kind');
      label.append(marker(m.kind), KINDS[m.kind] || 'Milestone');
      const text = el('span', 'proj-text');
      const link = safeLink(m.url, m.text);
      text.append(link || m.text.trim());
      item.append(date, label, text);
      list.append(item);
    }
    detail.append(list);
    if (focus) detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  let area = null;
  for (const project of rows) {
    if (project.area && project.area !== area) {
      area = project.area;
      chart.append(el('div', 'proj-group', area));
    }
    const row = el('button', 'proj-row');
    row.type = 'button';
    row.dataset.index = String(project.index);
    row.setAttribute('aria-pressed', 'false');
    const first = toTime(project.milestones[0].date);
    const past = project.milestones.filter(m => toTime(m.date) <= now);
    const lastPast = past.length ? toTime(past[past.length - 1].date) : first;
    const last = toTime(project.milestones[project.milestones.length - 1].date);
    row.setAttribute('aria-label', `${project.title}: ${project.milestones.length} milestones from ${formatDate(project.milestones[0].date)}. Show details.`);
    row.append(el('span', 'proj-label', project.title.trim()));
    const lane = el('span', 'proj-lane');
    const bar = el('span', 'proj-bar');
    bar.style.left = pos(first);
    bar.style.width = `calc(${pos(Math.max(lastPast, Math.min(now, last)))} - ${pos(first)})`;
    lane.append(bar);
    if (last > now) {
      const ahead = el('span', 'proj-bar is-ahead');
      ahead.style.left = pos(now);
      ahead.style.width = `calc(${pos(last)} - ${pos(now)})`;
      lane.append(ahead);
    }
    for (const m of project.milestones) {
      const dot = marker(m.kind);
      dot.style.left = pos(toTime(m.date));
      dot.title = `${formatDate(m.date)} · ${m.text}`;
      lane.append(dot);
    }
    row.append(lane);
    row.addEventListener('click', () => select(project, true));
    buttons.push(row);
    chart.append(row);
  }
  const today = el('span', 'proj-today');
  const frac = Math.min(1, Math.max(0, (now - from.getTime()) / span));
  today.style.left = `calc(var(--proj-label-w) + var(--proj-gap) + (100% - var(--proj-label-w) - var(--proj-gap)) * ${frac.toFixed(4)})`;
  chart.append(today);

  container.replaceChildren(legend, chart, detail);
  select(rows[0], false);
})();
