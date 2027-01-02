// Manual QA for the UI pass: navigation, contrast and style sprawl.
//
// Three things it asserts, each of which was actually broken:
//   1. Every /visualize/* route offers a working Back. All 13 were dead ends —
//      ten components accepted an `onBack` prop and discarded it.
//   2. No visible text sits at less than 4.5:1 against its background. The
//      accent unification briefly made the selected chat title near-black on a
//      dark ground, which this catches and a screenshot does not.
//   3. The number of distinct blur radii, border alphas and corner radii in the
//      built CSS stays small. That sprawl is what made the app look like three
//      different products.
//   4. No page requests an asset that 404s. The landing page asked for
//      /grid-pattern.svg twice per load; the file has never existed.
//   5. Adjacent sections on the landing page share a background. Six different
//      near-blacks were stacked on one page, so every boundary showed a band.
//   6. No page scrolls horizontally at phone, tablet or desktop width. `body {
//      overflow-x: hidden }` hides the symptom without fixing it, and does not
//      stop panning on every mobile browser.
//   7. On a phone, every control is at least 44px and no two overlap. The chat
//      page shipped a sidebar toggle at `fixed left-4 top-4` sitting exactly on
//      top of the header pill, and four controls between 36 and 40px.
//
// Run against a local preview build:
//   npm run build && npx vite preview --port 4173 &
//   npm i --no-save playwright && npx playwright install chromium
//   node scripts/ui-consistency-check.mjs
//
// Set CHROME_PATH to reuse a Chromium already installed on the machine.
// Set COLOR_SCHEME=light or dark (default dark) to check that theme; the site
// follows the device setting, so run it once for each.

import { readFileSync } from 'node:fs';

import { chromium } from 'playwright';

import { decodePng, pixelAt } from './lib/png.mjs';

const ORIGIN = process.env.ORIGIN || 'http://127.0.0.1:4173';
const COLOR_SCHEME = process.env.COLOR_SCHEME === 'light' ? 'light' : 'dark';

const VISUALIZERS = [
  'binarySearch', 'sortingAlgorithms', 'linkedList', 'longestSubarray',
  'spiralMatrix', 'rotateImage', 'binaryTree', 'stack', 'hareTortoise',
  'tree', 'neuralNetwork', 'graph', 'heap',
  'dynamicProgramming', 'topologicalSort', 'nQueens', 'trie', 'arraysHashing', 'twoPointers', 'slidingWindow', 'stackPattern', 'binarySearchPattern', 'linkedListPattern', 'treesPattern', 'triesPattern', 'heapPattern', 'backtrackingPattern', 'graphsPattern', 'advancedGraphsPattern', 'dp1Pattern', 'dp2Pattern', 'greedyPattern', 'intervalsPattern', 'mathPattern', 'bitsPattern',
  'gradientDescent', 'linearRegression', 'logisticRegression', 'overfitting', 'knn', 'pca', 'svm', 'kMeans', 'clustering', 'cnn', 'attention', 'sampling', 'decoding', 'decisionTree', 'naiveBayes', 'randomForest', 'gradientBoosting', 'evaluationMetrics', 'pVsNp', 'tokenization', 'embeddings', 'vectorSearch', 'transformer', 'mixtureOfExperts', 'kvCache', 'lora', 'quantization', 'mcp', 'rag', 'caching', 'loadBalancing', 'consistentHashing', 'playground', 'designProblems', 'upi', 'whatsapp', 'youtube', 'googleDocs',
];

const PAGES = ['/', '/chat', '/login', '/about', '/learn/interview-patterns', '/articles', '/articles/is-rsa-built-on-an-np-hard-problem', '/articles/ai-in-cybersecurity-attack-and-defence', '/articles/why-prompt-injection-cannot-be-fixed', '/articles/upi-payment-failed-money-debited', '/articles/is-p256-broken-2027-encryption-deadlines', '/articles/indian-bank-cyber-attacks-december-2026', '/articles/is-travelling-salesman-np-hard-or-np-complete', '/articles/microsoft-azure-outage-indigo-flights-december-2026', '/no-such-page',
  ...VISUALIZERS.map((v) => `/visualize/${v}`)];

const failures = [];
// Populated by the request listener installed below, keyed by the page under
// test so a 404 can be attributed to the route that asked for it.
const badRequests = [];
let currentPath = '';

function luminance([r, g, b]) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(fg, bg) {
  const a = luminance(fg) + 0.05;
  const b = luminance(bg) + 0.05;
  return Math.max(a, b) / Math.min(a, b);
}

// CHROME_PATH lets this run against a Chromium that is already on the machine
// (CI images, this repo's container) instead of one downloaded per Playwright
// version.
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: COLOR_SCHEME });

page.on('response', (res) => {
  if (res.status() === 404) badRequests.push(`${currentPath} -> 404 ${res.url()}`);
});
page.on('requestfailed', (req) => {
  // Aborted navigations while the harness moves on are not interesting, and
  // third-party origins (fonts, avatars) fail for reasons that belong to the
  // machine running this, not to the app.
  if (req.failure()?.errorText === 'net::ERR_ABORTED') return;
  if (!req.url().startsWith(ORIGIN)) return;
  badRequests.push(`${currentPath} -> failed ${req.url()} (${req.failure()?.errorText})`);
});

// --- 1. Back navigation --------------------------------------------------
let backOk = 0;
for (const route of VISUALIZERS) {
  currentPath = `/visualize/${route}`;
  await page.goto(`${ORIGIN}/visualize/${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  const back = await page.$('header button:has-text("Back")');
  if (!back) {
    failures.push(`${route}: no Back control`);
    continue;
  }
  await back.click();
  await page.waitForTimeout(900);
  // Opened directly (nothing of ours to go back to), Back goes to the page's
  // own category in the directory.
  if (page.url().startsWith(`${ORIGIN}/visualizations#directory-`)) backOk += 1;
  else failures.push(`${route}: Back landed on ${page.url()}`);
}
console.log(`Back navigation: ${backOk}/${VISUALIZERS.length}`);

// --- 2. Text contrast ----------------------------------------------------
let worst = { ratio: 99, where: '' };
for (const path of PAGES) {
  currentPath = path;
  await page.goto(`${ORIGIN}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3200);

  const samples = await page.evaluate(() => {
    const parse = (s) => {
      const m = (s.match(/[\d.]+/g) || []).map(Number);
      return { r: m[0] || 0, g: m[1] || 0, b: m[2] || 0, a: m[3] === undefined ? 1 : m[3] };
    };
    const rgb = (s) => { const c = parse(s); return [c.r, c.g, c.b]; };
    // Composite every translucent layer up the ancestor chain. Taking the
    // first non-transparent backgroundColor as if it were opaque is wrong:
    // `bg-primary/10` would be measured as full-strength primary.
    const opaque = (el) => {
      const layers = [];
      for (let n = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c.a > 0) layers.push(c);
        if (c.a >= 1) break;
      }
      let out = { r: 0, g: 0, b: 0 };
      for (let i = layers.length - 1; i >= 0; i--) {
        const c = layers[i];
        out = {
          r: c.r * c.a + out.r * (1 - c.a),
          g: c.g * c.a + out.g * (1 - c.a),
          b: c.b * c.a + out.b * (1 - c.a),
        };
      }
      return [out.r, out.g, out.b];
    };
    const out = [];
    for (const el of document.querySelectorAll('h1,h2,h3,p,span,a,button,label,li')) {
      const text = (el.textContent || '').trim();
      if (!text || text.length > 120) continue;
      if (el.children.length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.6) continue;
      // Gradient-clipped headings set color:transparent and paint via the
      // background; measuring their colour is meaningless.
      if (cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || cs.color === 'rgba(0, 0, 0, 0)') continue;
      // Anything still inside a fading overlay is not the page under test.
      if (el.closest('[data-loading-screen]')) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 8 || box.height < 8) continue;
      if (cs.backgroundImage && cs.backgroundImage.includes('gradient') && cs.webkitBackgroundClip === 'text') continue;
      out.push({ text: text.slice(0, 40), fg: rgb(cs.color), bg: opaque(el) });
    }
    return out;
  });

  for (const s of samples) {
    const ratio = contrast(s.fg, s.bg);
    if (ratio < worst.ratio) worst = { ratio, where: `${path} — "${s.text}"` };
    if (ratio < 4.5) failures.push(`${path}: "${s.text}" at ${ratio.toFixed(2)}:1`);
  }
}
console.log(`Worst text contrast: ${worst.ratio.toFixed(2)}:1 (${worst.where})`);

// --- 3. Back returns to where the user was --------------------------------
// Every navigation used to scroll to the top and the home grid kept its open
// category in component state, so the browser's (or mouse's) back button from
// a visualizer dumped the user at the top of the home page. And the page's own
// Back button pushed "/#visualizations", so browser back then bounced into the
// visualizer again. Each path below must return to the same list and scroll.
const where = () => page.evaluate(() => ({ url: location.pathname + location.search, y: Math.round(scrollY) }));
const near = (a, b) => a.url === b.url && Math.abs(a.y - b.y) <= 40;
const openCard = async (href) => {
  await page.click(`a[href="${href}"]`);
  await page.waitForURL(`**${href}`);
  await page.waitForTimeout(900);
};
currentPath = '/visualizations';
// Start from a neutral page so the history entry before the list is not a
// visualizer left over from the previous check: a real "bounce" would still
// land on /visualize/knn, but an unrelated earlier page must not look like one.
await page.goto(`${ORIGIN}/about`, { waitUntil: 'networkidle' });
await page.goto(`${ORIGIN}/visualizations`, { waitUntil: 'networkidle' });
await page.locator('a[href="/visualize/knn"]').scrollIntoViewIfNeeded();
const before = await where();
await openCard('/visualize/knn');
if ((await where()).y > 5) failures.push('Back: a newly opened visualizer did not start at the top');
await page.goBack();
await page.waitForTimeout(1300);
const afterBrowserBack = await where();
if (!near(afterBrowserBack, before)) failures.push(`Back: browser back went to ${JSON.stringify(afterBrowserBack)}, expected ${JSON.stringify(before)}`);
await openCard('/visualize/knn');
await page.click('header button:has-text("Back")');
await page.waitForTimeout(1300);
const afterOwnBack = await where();
if (!near(afterOwnBack, before)) failures.push(`Back: the page's Back button went to ${JSON.stringify(afterOwnBack)}, expected ${JSON.stringify(before)}`);
await page.goBack();
await page.waitForTimeout(1000);
if ((await where()).url.startsWith('/visualize/')) failures.push('Back: browser back after the Back button bounced into the visualizer again');
// A link inside page text (KNN links to Vector Search) is a router navigation, so Back returns to KNN.
currentPath = '/visualize/knn';
await page.goto(`${ORIGIN}/visualize/knn`, { waitUntil: 'networkidle' });
await page.locator('a[href="/visualize/vectorSearch"]').first().scrollIntoViewIfNeeded();
const onKnn = await where();
await page.locator('a[href="/visualize/vectorSearch"]').first().click();
await page.waitForURL('**/visualize/vectorSearch');
await page.waitForTimeout(900);
await page.click('header button:has-text("Back")');
await page.waitForTimeout(1300);
const backToKnn = await where();
if (!near(backToKnn, onKnn)) failures.push(`Back: from a cross-link went to ${JSON.stringify(backToKnn)}, expected ${JSON.stringify(onKnn)}`);
console.log(`Back keeps place: list ${JSON.stringify(before)}; browser back ${JSON.stringify(afterBrowserBack)}; page Back ${JSON.stringify(afterOwnBack)}; cross-link ${JSON.stringify(backToKnn)}`);

// --- 4. Background continuity on the landing page ------------------------
// Measured from the pixels the browser painted, not from computed styles: the
// bands on this page came from gradient overlays whose top edge landed on a
// section boundary, and a computed-style walk cannot see those at all.
//
// Sampled in the left margin, away from content, and compared row to row. A
// designed gradient changes by a fraction of a level per row; a seam is a step.
currentPath = '/';
await page.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
// Settle every whileInView animation first, or the shot catches sections
// mid-transition and their own opacity reads as a band.
await page.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 300));
  }
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 400));
});

const shot = decodePng(await page.screenshot({ fullPage: true }));

// Sample the outer gutters only. Every container on this page is
// `container mx-auto px-4`, and every card sits inside a max-w-* box, so
// nothing but the page background reaches the first and last dozen pixels at
// 1280. Sampling at 2% and 5% of the width instead put the columns straight
// through the header logo and the footer wordmark, which is not banding.
const columns = [];
for (let x = 2; x <= 12; x += 2) columns.push(x, shot.width - 1 - x);
const rowValue = (y) => {
  const vals = columns
    .map((x) => pixelAt(shot, x, y).reduce((a, b) => a + b, 0) / 3)
    .sort((a, b) => a - b);
  const m = vals.length >> 1;
  return vals.length % 2 ? vals[m] : (vals[m - 1] + vals[m]) / 2;
};

// Compare the median of five rows on each side, with a three-row gap in the
// middle. A 1px rule -- the footer's border-t, a card edge -- is then one
// outlier in a five-row median and moves nothing, while a band shifts every
// row on one side. Comparing single rows either side of a gap is not enough:
// the rule simply lands on one of the two rows being compared, which is how
// the footer's border read as a 12-level step.
const GAP = 3;
const BAND = 5;
const THRESHOLD = 4;
const bandValue = (from) => {
  const vals = [];
  for (let i = 0; i < BAND; i++) vals.push(rowValue(from + i));
  vals.sort((a, b) => a - b);
  return vals[BAND >> 1];
};

let biggest = { step: 0, y: 0 };
const steps = [];
for (let y = GAP + BAND; y < shot.height - GAP - BAND; y++) {
  const step = Math.abs(bandValue(y + GAP) - bandValue(y - GAP - BAND + 1));
  if (step > biggest.step) biggest = { step, y };
  if (step > THRESHOLD) steps.push({ y, step: Number(step.toFixed(1)) });
}
console.log(`\nBackground continuity (${shot.width}x${shot.height}): largest step is ${biggest.step.toFixed(1)} levels at y=${biggest.y}`);
if (steps.length) {
  console.log('  steps over', THRESHOLD, 'levels:', steps.slice(0, 10).map((s) => `y=${s.y} (${s.step})`).join(', '));
  failures.push(`background banding: ${steps.length} row(s) step by more than ${THRESHOLD} levels, worst ${biggest.step.toFixed(1)} at y=${biggest.y}`);
}

// --- 5. Horizontal overflow ----------------------------------------------
console.log('\nHorizontal overflow:');
for (const [w, h] of [[390, 844], [768, 1024], [1280, 900]]) {
  await page.setViewportSize({ width: w, height: h });
  for (const path of [
    '/', '/chat',
    // The new routes draw wide fixed-size grids, so they are exactly the ones
    // at risk here. This loop used to cover only the two pages above.
    '/visualize/dynamicProgramming', '/visualize/nQueens',
    '/visualize/topologicalSort', '/visualize/trie',
  ]) {
    currentPath = path;
    await page.goto(`${ORIGIN}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2600);
    const over = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      // Name the culprit: the widest element whose own box sticks out, skipping
      // anything inside a scroll container (a code block is meant to overflow).
      widest: [...document.querySelectorAll('body *')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          if (r.width === 0) return false;
          if (r.right <= window.innerWidth + 2 && r.left >= -2) return false;
          for (let n = el.parentElement; n; n = n.parentElement) {
            const o = getComputedStyle(n).overflowX;
            if (o === 'auto' || o === 'scroll' || o === 'hidden') return false;
          }
          return true;
        })
        .map((el) => `${el.tagName}.${String(el.className).slice(0, 50)}`)
        .slice(0, 3),
    }));
    const excess = over.scrollW - over.clientW;
    console.log(`  ${String(w).padStart(4)}px ${path.padEnd(6)} scrollWidth ${over.scrollW} vs ${over.clientW}`);
    if (excess > 2) {
      failures.push(`${path} at ${w}px: page scrolls ${excess}px horizontally${over.widest.length ? ' — ' + over.widest.join(', ') : ''}`);
    }
  }
}
await page.setViewportSize({ width: 1280, height: 900 });

// --- 6. Touch affordances on a phone --------------------------------------
// Rendered-text contrast and page overflow both passed on /chat while its
// controls overlapped each other and sat below the minimum touch size, because
// nothing was looking at control geometry.
console.log('\nTouch affordances at 360px:');
await page.setViewportSize({ width: 360, height: 740 });
for (const path of ['/', '/chat']) {
  currentPath = path;
  await page.goto(`${ORIGIN}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  const touch = await page.evaluate(() => {
    const visible = (el) => {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.1) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
    };
    const controls = [...document.querySelectorAll('button,a,[role="button"],input,textarea,select')].filter(visible);

    const name = (el) =>
      (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim().slice(0, 28)
      || `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 20)}`;

    // WCAG 2.5.5 asks for 44x44, but 2.5.8 — the AA criterion — sets 24x24 and
    // exempts links inline in text. A 237x32 wordmark link is genuinely easy to
    // hit; a 40x40 icon button is the shape that actually gets missed. So:
    // flag anything thinner than 24px in either direction, and anything under
    // 44px in BOTH. That keeps the icon buttons honest without failing every
    // wide, short text link.
    const tooSmall = controls
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (Math.min(r.width, r.height) < 24) return true;
        return r.width < 44 && r.height < 44;
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `${Math.round(r.width)}x${Math.round(r.height)} ${name(el)}`;
      });

    // Two controls sitting on top of each other is always a mistake; the chat
    // page had a drawer toggle pinned over its own header.
    const overlaps = [];
    const positioned = controls.filter((el) => ['fixed', 'absolute'].includes(getComputedStyle(el).position));
    for (const a of positioned) {
      for (const b of controls) {
        if (a === b || a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ox > 4 && oy > 4) overlaps.push(`${name(a)} over ${name(b)} (${Math.round(ox)}x${Math.round(oy)}px)`);
      }
    }
    return { count: controls.length, tooSmall, overlaps: [...new Set(overlaps)] };
  });

  console.log(`  ${path.padEnd(6)} ${touch.count} controls, ${touch.tooSmall.length} under 44px, ${touch.overlaps.length} overlapping`);
  for (const t of touch.tooSmall) failures.push(`${path}: control ${t} is under the 44px touch minimum`);
  for (const o of touch.overlaps) failures.push(`${path}: overlapping controls — ${o}`);
}

// --- 6b. Android interaction ----------------------------------------------
// Headless Chromium has no soft keyboard, paints no tap highlight and has no
// pull-to-refresh, so everything above passed while all three were broken on a
// real phone. What can be checked is that the settings which prevent them are
// in place, plus the keyboard approximated as what resizes-content turns it
// into: the viewport getting shorter.
console.log('\nAndroid interaction on /chat:');
currentPath = '/chat';
await page.goto(`${ORIGIN}/chat`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);

const android = await page.evaluate(() => {
  const meta = document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
  // Not the computed value: desktop Chromium's default is already
  // rgba(0,0,0,0), so that passes whether or not the app sets anything. Look
  // for a rule that applies to <html> and declares it.
  let tapHighlight = 'not declared';
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = [...sheet.cssRules]; } catch { continue; }
    // Keep the rule itself as well as anything nested in it: style rules have
    // a (usually empty) cssRules list too, now that CSS nesting exists.
    const flat = rules.flatMap((r) => [r, ...(r.cssRules ?? [])]);
    for (const rule of flat) {
      // Read from the rule's own cssText: Chromium's style.getPropertyValue
      // and style.cssText both omit this prefixed property even where the rule
      // declares it.
      const value = rule.cssText?.match(/-webkit-tap-highlight-color:\s*([^;]+)/)?.[1];
      if (value && rule.selectorText && document.documentElement.matches(rule.selectorText)) {
        tapHighlight = value.trim();
      }
    }
  }
  const list = document.querySelector('main .overflow-y-auto');
  return {
    meta,
    tapHighlight,
    listOverscroll: list ? getComputedStyle(list).overscrollBehaviorY : 'no list',
  };
});
const transparent = /^(transparent|rgba\(0, ?0, ?0, ?0\))$/.test(android.tapHighlight);
const resizes = android.meta.includes('interactive-widget=resizes-content');
const contained = android.listOverscroll === 'contain';
console.log(`  viewport meta resizes-content : ${resizes ? 'yes' : 'NO'}`);
console.log(`  tap highlight on <html>       : ${android.tapHighlight}`);
console.log(`  message list overscroll-y     : ${android.listOverscroll}`);
if (!resizes) failures.push('/chat: viewport meta lacks interactive-widget=resizes-content — the Android keyboard will cover the composer');
if (!transparent) failures.push(`/chat: tap highlight is ${android.tapHighlight}, not transparent — Android flashes a box on every tap`);
if (!contained) failures.push(`/chat: message list overscroll-behavior-y is ${android.listOverscroll} — dragging down at the top triggers pull-to-refresh`);

// Fill the list so it scrolls (no backend means no messages), pin it to the
// bottom, then "open the keyboard".
const keyboard = async (pinned) => {
  await page.setViewportSize({ width: 360, height: 740 });
  // Let the list's ResizeObserver handle the return to full height before
  // scrolling. The page deliberately ignores scroll events that land while a
  // resize is still pending (they are the browser relaying out), so scrolling
  // in the same frame as the resize would test the guard, not the reader.
  await page.waitForTimeout(300);
  await page.evaluate((pinned) => {
    const list = document.querySelector('main .overflow-y-auto');
    if (!list) return;
    if (!list.querySelector('[data-filler]')) {
      const filler = document.createElement('div');
      filler.dataset.filler = '';
      filler.style.height = '3000px';
      list.append(filler);
    }
    list.scrollTop = pinned ? list.scrollHeight : 0;
  }, pinned);
  await page.waitForTimeout(200);
  await page.setViewportSize({ width: 360, height: 420 });
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const list = document.querySelector('main .overflow-y-auto');
    const composer = document.querySelector('textarea');
    if (!list || !composer) return null;
    return {
      gap: Math.round(list.scrollHeight - list.scrollTop - list.clientHeight),
      scrollTop: Math.round(list.scrollTop),
      composerBottom: Math.round(composer.getBoundingClientRect().bottom),
      innerHeight: window.innerHeight,
    };
  });
};

const pinnedRun = await keyboard(true);
const unpinnedRun = await keyboard(false);
if (!pinnedRun || !unpinnedRun) {
  failures.push('/chat: could not find the message list or composer for the keyboard check');
} else {
  console.log(`  keyboard open, was at bottom  : ${pinnedRun.gap}px from bottom, composer ends at ${pinnedRun.composerBottom}/${pinnedRun.innerHeight}`);
  console.log(`  keyboard open, was scrolled up: scrollTop ${unpinnedRun.scrollTop}`);
  if (pinnedRun.composerBottom > pinnedRun.innerHeight) {
    failures.push(`/chat: composer ends at ${pinnedRun.composerBottom}px in a ${pinnedRun.innerHeight}px viewport — hidden behind the keyboard`);
  }
  if (pinnedRun.gap > 2) {
    failures.push(`/chat: shrinking the viewport left a pinned list ${pinnedRun.gap}px short of the bottom — the newest message is hidden`);
  }
  if (unpinnedRun.scrollTop !== 0) {
    failures.push(`/chat: shrinking the viewport moved a list the reader had scrolled up (scrollTop ${unpinnedRun.scrollTop})`);
  }
}
await page.setViewportSize({ width: 1280, height: 900 });

// --- 6c. "How it works" guides follow the animation -------------------------
// Each of the four newest visualizers has a guide whose highlighted stage is
// meant to track the animation. Unit tests prove the step → stage mapping; this
// proves the page actually wires it up: nothing highlighted before Start, then
// exactly one stage highlighted at every step, and the highlight moves.
console.log('\nAlgorithm guides:');
for (const route of ['/visualize/dynamicProgramming', '/visualize/nQueens', '/visualize/topologicalSort', '/visualize/trie']) {
  currentPath = route;
  await page.goto(`${ORIGIN}${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const guide = page.locator('[data-algorithm-guide]');
  if ((await guide.count()) !== 1) {
    failures.push(`${route}: expected one "How it works" guide, found ${await guide.count()}`);
    continue;
  }
  const highlighted = () => guide.locator('[aria-current="step"]');
  const before = await highlighted().count();

  const seen = new Set();
  let badCounts = 0;
  const forward = page.getByRole('button', { name: 'Step forward' });
  for (let i = 0; i < 12 && (await forward.isEnabled()); i++) {
    await forward.click();
    await page.waitForTimeout(60);
    const count = await highlighted().count();
    if (count !== 1) badCounts++;
    else seen.add(await highlighted().first().innerText());
  }
  console.log(`  ${route.padEnd(32)} before start: ${before} highlighted; ${seen.size} distinct stage(s) in 12 steps`);
  if (before !== 0) failures.push(`${route}: a guide stage is highlighted before the animation starts`);
  if (badCounts) failures.push(`${route}: ${badCounts} step(s) highlighted other than exactly one guide stage`);
  if (seen.size < 2) failures.push(`${route}: the guide highlight never moved across 12 steps`);
}

// --- 6d. Chat visualizations, against a faked backend ----------------------
// The chat's visualizations need the backend and the model, neither of which
// this checker has. So the backend is faked at the network layer, speaking the
// real contract: an answer, then one "Visualize this with an example" button;
// on click, POST /chat/visualize returns {feasible, reason, scene}. Scenes
// come from the fixtures the unit tests and the backend's validator also use.
//
// Three conversations, three outcomes:
//   1. a trace: the player opens, and every step moves both the explanation
//      and the highlighted code line;
//   2. a decline: the model says it can't be traced faithfully, and the
//      player says so calmly instead of erroring;
//   3. a renderer crash (simulated by making Math.abs throw on a sentinel
//      value only BarsView feeds it): the boundary contains it and the chat
//      is still there.
console.log('\nChat visualizations (faked backend):');
{
  const fixture = (name) =>
    JSON.parse(readFileSync(new URL(`../src/lib/scene/fixtures/${name}.json`, import.meta.url), 'utf8'));
  const twoSum = fixture('twoSum');
  const SENTINEL = 424242;
  const crashing = {
    title: 'Crash test', summary: '', structures: [{ id: 'a', type: 'bars', label: 'a' }],
    steps: [{ title: 'x', explanation: 'x', states: [{ structure: 'a', items: ['1', String(SENTINEL)] }] }],
  };
  const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
  const answerFor = (question) =>
    sse({ type: 'text', content: `An answer about ${question}.` }) +
    sse({ type: 'suggestions', autoOpen: false, data: [{ title: 'Visualize this with an example', kind: 'context' }] });
  const outcomeFor = (context) =>
    context.includes('prove') ? { feasible: false, reason: 'This is a proof, not a step-by-step process.' }
      : context.includes('crash') ? { feasible: true, scene: crashing }
        : { feasible: true, scene: twoSum };

  for (const [w, h] of [[1280, 900], [390, 844]]) {
    currentPath = `/chat (viz, ${w}px)`;
    const pg = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: COLOR_SCHEME });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.addInitScript((sentinel) => {
      const abs = Math.abs;
      Math.abs = (x) => {
        if (x === sentinel) throw new Error('simulated renderer crash');
        return abs(x);
      };
    }, SENTINEL);
    let visualizeCalls = 0;
    let healthPings = 0;
    await pg.route(
      (url) =>
        ['/sessions', '/chat', '/chat/visualize', '/chat/visualize/program', '/health'].includes(url.pathname) &&
        url.origin !== new URL(ORIGIN).origin,
      async (route) => {
        const path = new URL(route.request().url()).pathname;
        const body = JSON.parse(route.request().postData() || '{}');
        if (path === '/health') {
          healthPings++;
          return route.fulfill({ json: { status: 'OK' } });
        }
        if (path === '/sessions') return route.fulfill({ json: { session_id: '11111111-2222-3333-4444-555555555555' } });
        // A cold backend: the reply starts only after ~9s.
        if (body.user_input === 'slow start') await new Promise((r) => setTimeout(r, 9000));
        // No traced programs here (they need Python from a CDN): an older
        // backend's 404, so the app falls back to asking for the scene.
        if (path === '/chat/visualize/program') return route.fulfill({ status: 404, json: { detail: 'Not Found' } });
        if (path === '/chat/visualize') {
          visualizeCalls++;
          return route.fulfill({ json: outcomeFor(body.context) });
        }
        return route.fulfill({ headers: { 'content-type': 'text/event-stream' }, body: answerFor(body.user_input) });
      },
    );
    await pg.goto(`${ORIGIN}/chat`, { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(2000);

    const ask = async (question) => {
      const before = await pg.locator('[data-viz-suggestions] button').count();
      await pg.locator('textarea').fill(question);
      await pg.locator('textarea').press('Enter');
      await pg.waitForFunction(
        (n) => document.querySelectorAll('[data-viz-suggestions] button').length > n, before, { timeout: 8000 },
      );
      return pg.locator('[data-viz-suggestions] button').last();
    };
    const player = pg.locator('[data-scene-player]');

    // 1. A trace.
    let chip;
    try {
      chip = await ask('explain two sum');
    } catch {
      failures.push(`${currentPath}: no "Visualize this" button appeared under the answer`);
      await pg.close();
      continue;
    }
    // A short answer is on screen in full as soon as it arrives. It used to be
    // re-typed at 15ms a character after arriving.
    const shownAtOnce = await pg.getByText('An answer about explain two sum.', { exact: true }).isVisible();
    if (!shownAtOnce) failures.push(`${currentPath}: a short answer was not shown in full on arrival`);
    if (healthPings < 1) failures.push(`${currentPath}: opening the site did not ping /health to wake the backend`);

    const perAnswer = await pg.locator('[data-viz-suggestions]').last().locator('button').count();
    if (perAnswer !== 1) failures.push(`${currentPath}: expected one button per answer, got ${perAnswer}`);
    if (visualizeCalls !== 0) failures.push(`${currentPath}: a visualization was requested before any click`);

    // The old p5 sketches listened on the whole window: a space typed here
    // stepped every visualization in the conversation.
    await pg.locator('textarea').press('Space');
    if ((await player.count()) !== 0) failures.push(`${currentPath}: typing in the chat box opened a visualization`);

    await chip.click();
    const forward = pg.getByRole('button', { name: 'Step forward' });
    await forward.waitFor({ timeout: 8000 });
    const seen = [];
    for (let i = 0; i < twoSum.steps.length; i++) {
      await forward.click();
      await pg.waitForTimeout(80);
      seen.push([
        await player.locator('[aria-live="polite"] h3').innerText(),
        await player.locator('[aria-current="true"]').innerText().catch(() => ''),
      ]);
    }
    const titlesMatch = seen.every(([title], i) => title === twoSum.steps[i].title);
    const linesMatch = seen.every(([, line], i) => line.startsWith(String(twoSum.steps[i].code_line)));
    const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (!titlesMatch) failures.push(`${currentPath}: the explanation did not follow the steps`);
    if (!linesMatch) failures.push(`${currentPath}: the highlighted code line did not follow the steps`);
    if (overflow > 0) failures.push(`${currentPath}: the player overflows the viewport by ${overflow}px`);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);
    if ((await player.count()) !== 0) failures.push(`${currentPath}: Escape did not close the player`);

    // 2. A decline.
    await (await ask('prove the halting problem')).click();
    const declined = await pg.locator('[data-scene-declined]').waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (!declined) failures.push(`${currentPath}: a declined visualization did not show its reason`);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);

    // 3. A renderer crash.
    await (await ask('crash test')).click();
    const contained = await pg.locator('[data-scene-crashed]').waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (!contained) failures.push(`${currentPath}: a renderer crash was not contained by the boundary`);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);
    const chatAlive = await pg.locator('textarea').isVisible();
    if (!chatAlive) failures.push(`${currentPath}: the chat was gone after a renderer crash`);

    // 4. A slow start: after 8s with no reply the indicator says why.
    let slowNote = true;
    if (w === 1280) {
      await pg.locator('textarea').fill('slow start');
      await pg.locator('textarea').press('Enter');
      slowNote = await pg.getByText(/Waking up the server/).waitFor({ timeout: 8800 }).then(() => true, () => false);
      if (!slowNote) failures.push(`${currentPath}: a slow reply showed no "waking up" note`);
      await pg.getByText('An answer about slow start.', { exact: true }).waitFor({ timeout: 5000 });
      if (await pg.getByText(/Waking up the server/).count()) {
        failures.push(`${currentPath}: the "waking up" note stayed after the reply arrived`);
      }
    }

    console.log(
      `  ${String(w).padStart(4)}px  trace: explanation ${titlesMatch ? 'follows' : 'WRONG'}, code line ${linesMatch ? 'follows' : 'WRONG'}; ` +
      `decline ${declined ? 'shown' : 'MISSING'}; crash ${contained && chatAlive ? 'contained' : 'NOT CONTAINED'}; ` +
      `answer ${shownAtOnce ? 'instant' : 'DELAYED'}; wake ping ${healthPings ? 'sent' : 'MISSING'}; ` +
      `${w === 1280 ? `slow note ${slowNote ? 'shown' : 'MISSING'}; ` : ''}` +
      `${visualizeCalls} generation(s) for 3 clicks`,
    );
    // The simulated crash is expected to reach React's error handling; any
    // other page error is a real failure.
    for (const e of errors.filter((m) => !m.includes('simulated renderer crash'))) {
      failures.push(`${currentPath}: page error: ${e}`);
    }
    await pg.close();
  }
}

// --- 7. Style sprawl -----------------------------------------------------
const css = await page.evaluate(async () => {
  const link = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .map((l) => l.href).find((h) => h.includes('.css'));
  return link ? (await fetch(link)).text() : '';
});
const count = (re) => new Set(css.match(re) || []).size;
console.log('Distinct backdrop-blur values :', count(/--tw-backdrop-blur:\s*blur\([^)]+\)/g));
console.log('Distinct border-radius values :', count(/border-radius:\s*[^;}]+/g));

await browser.close();

if (badRequests.length) {
  console.log(`\n${badRequests.length} failed request(s):`);
  [...new Set(badRequests)].slice(0, 15).forEach((r) => console.log('  ', r));
  failures.push(`${badRequests.length} request(s) 404'd or failed`);
} else {
  console.log('Failed/404 requests       : none');
}

if (failures.length) {
  console.log(`\n${failures.length} failure(s):`);
  failures.slice(0, process.env.SHOW_ALL ? Infinity : 25).forEach((f) => console.log('  ', f));
  process.exit(1);
}
console.log('\nAll checks passed.');
