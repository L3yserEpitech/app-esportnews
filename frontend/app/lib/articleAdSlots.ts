// Where the in-article ad blocks go: between two top-level blocks of the
// sanitized body, never inside a list, a quote, a table or an embed wrapper.

const MIN_WORDS_FIRST = 250;
const MIN_WORDS_SECOND = 600;
const PARAGRAPHS_BEFORE_FIRST = 2;
const MIN_WORDS_BETWEEN = 250;
const MIN_WORDS_AFTER = 100;

const VOID_TAGS = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'source', 'track', 'wbr']);
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

interface Block {
  tag: string;
  start: number;
  words: number;
}

function countWords(html: string): number {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').trim();
  return text ? text.split(/\s+/).length : 0;
}

function topLevelBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let depth = 0;
  let tag = '';
  let start = 0;
  for (const match of html.matchAll(TAG)) {
    const [whole, closing, rawName, attrs] = match;
    const name = rawName.toLowerCase();
    const index = match.index ?? 0;
    if (closing) {
      if (depth === 0) continue;
      depth -= 1;
      if (depth === 0) blocks.push({ tag, start, words: countWords(html.slice(start, index + whole.length)) });
    } else if (VOID_TAGS.has(name) || attrs.trimEnd().endsWith('/')) {
      if (depth === 0) blocks.push({ tag: name, start: index, words: 0 });
    } else {
      if (depth === 0) {
        tag = name;
        start = index;
      }
      depth += 1;
    }
  }
  return blocks;
}

/**
 * Cuts the body into at most three parts; an ad block goes between two parts.
 * Short articles stay whole.
 */
export function splitArticleForAds(html: string): string[] {
  const blocks = topLevelBlocks(html);
  const total = countWords(html);
  if (total < MIN_WORDS_FIRST) return [html];

  const before: number[] = [];
  let words = 0;
  for (const block of blocks) {
    before.push(words);
    words += block.words;
  }

  let paragraphs = 0;
  let first = -1;
  for (let i = 0; i < blocks.length - 1; i++) {
    if (blocks[i].tag === 'p' && blocks[i].words > 0) paragraphs += 1;
    if (paragraphs === PARAGRAPHS_BEFORE_FIRST) {
      first = i + 1;
      break;
    }
  }
  if (first === -1 || total - before[first] < MIN_WORDS_AFTER) return [html];

  const cuts = [blocks[first].start];
  if (total >= MIN_WORDS_SECOND) {
    const second = blocks.findIndex(
      (block, i) =>
        i > first &&
        block.tag === 'h2' &&
        before[i] >= total / 2 &&
        before[i] - before[first] >= MIN_WORDS_BETWEEN &&
        total - before[i] >= MIN_WORDS_AFTER,
    );
    if (second !== -1) cuts.push(blocks[second].start);
  }

  return [0, ...cuts].map((from, i) => html.slice(from, cuts[i] ?? html.length));
}
