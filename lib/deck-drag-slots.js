/**
 * Pure helpers for page cell drop targets (used by renderer and tests).
 */

function listSoundCardsInDomOrder(cards) {
  return cards.filter((c) => c && c.id !== 'add-sound-card');
}

/**
 * @param {number} pageStart first global DOM index on this page (includes add card index 0)
 * @param {number} cellIndex 0..slotsPerPage-1 on visible grid
 */
function cellToGlobalInsertIndex(pageStart, cellIndex) {
  return pageStart + Math.max(0, cellIndex);
}

/**
 * Compute cell layout metrics from a visible anchor card.
 * @param {{ left: number, top: number, width: number, height: number }} gridRect
 * @param {{ left: number, top: number, width: number, height: number }} anchorRect
 */
function computeCellSlotRect(gridRect, anchorRect, cols, rows, cellIndex, gap = 10) {
  const cardW = anchorRect.width >= 40 ? anchorRect.width : 100;
  const cardH = anchorRect.height >= 40 ? anchorRect.height : 100;
  const slotsPerPage = cols * rows;
  const idx = Math.max(0, Math.min(slotsPerPage - 1, cellIndex));
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const totalW = cols * cardW + (cols - 1) * gap;
  const originLeft = gridRect.left + Math.max(0, (gridRect.width - totalW) / 2);
  const rowTop = anchorRect.top;
  return {
    left: originLeft + c * (cardW + gap) - gridRect.left,
    top: rowTop - gridRect.top + r * (cardH + gap),
    width: cardW,
    height: cardH,
  };
}

function reorderCardList(cards, dragged, targetGlobalIndex) {
  const list = cards.slice();
  const from = list.indexOf(dragged);
  if (from < 0) return list;
  list.splice(from, 1);
  let insertAt = targetGlobalIndex;
  if (from < insertAt) insertAt -= 1;
  insertAt = Math.max(0, Math.min(list.length, insertAt));
  list.splice(insertAt, 0, dragged);
  return list;
}

function buttonOrderFromCards(cards) {
  const order = [];
  for (const card of cards) {
    if (!card.dataset || !card.dataset.soundData) continue;
    try {
      const data = JSON.parse(card.dataset.soundData);
      if (data.id) order.push(data.id);
    } catch {
      // ignore
    }
  }
  return order;
}

module.exports = {
  listSoundCardsInDomOrder,
  cellToGlobalInsertIndex,
  computeCellSlotRect,
  reorderCardList,
  buttonOrderFromCards,
};