/* Splits over-long documents into A4 sheets in the browser (preview and print use the same code).

   Rules
   - A sheet is 297 mm tall. Content that does not fit moves to a new sheet that repeats a slim header
     and the footer, and every sheet is renumbered "Page n of N".
   - A heading is never left alone at the bottom of a sheet: it moves to the next sheet together with the
     section that follows it. Clauses, tables rows, signature blocks are never cut in half either.
   - Pure DOM; does nothing where layout is unavailable (tests, server). */

const KEEP_WITH_NEXT = '.doc-section, .doc-subhead, .section-heading';
const FIXED = '.doc-head, .doc-foot';

export function pageBreakIndex(units, limit) {
  const k = units.findIndex((u) => u.bottom > limit);
  if (k < 0) return -1;
  let at = k;
  while (at > 1 && units[at - 1].keepWithNext) at--; // pull a heading along with its section
  return Math.max(at, 1); // always keep at least one block per sheet, so the loop ends
}

const FIT_FLOOR = 0.7;

/** Zoom that makes `height` of content fit in `room` (never enlarges, never below `floor`). */
export const fitFactor = (height, room, floor = 0.6) => (height <= room || !height ? 1 : Math.max(floor, room / height));

export function paginateSheets(root, {fit = false} = {}) {
  if (!root?.querySelectorAll || typeof document === 'undefined' || !document.createElement) return 0;
  const hidden = root.id === 'print-area';
  const saved = root.style.cssText;
  if (hidden) root.style.cssText = 'display:block;position:absolute;left:-99999px;top:0;visibility:hidden';
  try {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;height:297mm;width:1px';
    root.appendChild(probe);
    const A4 = probe.offsetHeight; // layout size: unaffected by dialog animation transforms
    probe.remove();
    if (!A4) return 0;

    for (const old of root.querySelectorAll('.doc-page.is-continued')) old.remove();
    if (fit) return fitSheets(root, A4);
    let made = 0;
    for (const first of [...root.querySelectorAll('.doc-page')]) {
      let page = first;
      for (let guard = 0; guard < 12; guard++) {
        const zoom = page.style.zoom;
        page.style.zoom = '1';
        const rect = page.getBoundingClientRect();
        const style = getComputedStyle(page);
        const foot = page.querySelector(':scope > .doc-foot');
        const footH = foot ? foot.getBoundingClientRect().height + 8 : 0;
        const limit = rect.top + A4 - parseFloat(style.paddingBottom) - footH;
        const units = [...page.children]
          .filter((c) => !c.matches(FIXED))
          .map((el) => ({el, bottom: el.getBoundingClientRect().bottom, keepWithNext: el.matches(KEEP_WITH_NEXT)}));
        const at = rect.height > A4 + 2 ? pageBreakIndex(units, limit) : -1;
        page.style.zoom = zoom;
        if (at < 0 || units.length < 2) break;

        const next = document.createElement('article');
        next.className = page.className.replace(' is-continued', '') + ' is-continued';
        const head = page.querySelector(':scope > .doc-head');
        if (head) {
          const h = head.cloneNode(true);
          h.classList.add('doc-head-cont');
          next.appendChild(h);
        }
        for (const u of units.slice(at)) next.appendChild(u.el);
        if (foot) next.appendChild(foot.cloneNode(true));
        page.after(next);
        made++;
        page = next;
      }
    }
    // renumber only documents that now span several sheets
    const sheets = [...root.querySelectorAll('.doc-page')];
    if (made || sheets.some((s) => s.querySelector('.doc-page-no'))) {
      sheets.forEach((s, i) => {
        const foot = s.querySelector(':scope > .doc-foot');
        if (!foot) return;
        let no = foot.querySelector('.doc-page-no');
        if (!no) {
          no = document.createElement('span');
          no.className = 'doc-page-no';
          foot.appendChild(no);
        }
        no.textContent = `Page ${i + 1} of ${sheets.length}`;
      });
    }
    return made;
  } finally {
    if (hidden) root.style.cssText = saved;
  }
}

/* "Fit" mode: a document keeps exactly the sheets it was written with (e.g. Information, Package, Contract).
   A sheet whose content is too tall is compacted (text and spacing shrink together) instead of spilling
   onto an extra sheet. */
function fitSheets(root, A4full) {
  const A4 = A4full; // a sheet is at least one A4 tall, so only taller content counts as overflow
  const target = A4 - 6; // when compacting, aim a little under the edge (PDF engines differ slightly)
  for (const page of root.querySelectorAll('.doc-page')) {
    page.classList.add('is-sheet');
    let body = page.querySelector(':scope > .doc-fit');
    if (!body) {
      const parts = [...page.children].filter((c) => !c.matches(FIXED));
      if (!parts.length) continue;
      body = document.createElement('div');
      body.className = 'doc-fit';
      parts[0].before(body);
      parts.forEach((p) => body.appendChild(p));
    }
    const zoom = page.style.zoom;
    page.style.zoom = '1';
    body.style.zoom = '';
    // Normal documents already fit and are left at their original size. Only a sheet that really
    // overflows is compacted, and never by more than FIT_FLOOR.
    for (let pass = 0; pass < 8 && page.offsetHeight > A4 + 1; pass++) {
      const h = body.offsetHeight;
      const f = fitFactor(h, h - (page.offsetHeight - target), FIT_FLOOR);
      const z = Math.max(FIT_FLOOR, (parseFloat(body.style.zoom) || 1) * f);
      body.style.zoom = String(+z.toFixed(4));
      if (z <= FIT_FLOOR) break;
    }
    page.style.zoom = zoom;
  }
  return 0;
}
