// Draws the picture shown when a page is shared: one for each article and a
// default for everything else. Run it after adding an article or changing a title:
//   npm run build
//   npm i --no-save playwright && npx playwright install chromium
//   node scripts/og-images.mjs
// Set CHROME_PATH to reuse a Chromium already installed on the machine.

import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { publicPages } from '../dist-ssr/entry-server.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const card = (title, label) => `<!DOCTYPE html><style>
  * { margin: 0; box-sizing: border-box }
  body { width: 1200px; height: 630px; padding: 72px; display: flex; flex-direction: column; justify-content: space-between;
    background: radial-gradient(circle at 85% 15%, #0f3d3a 0, transparent 45%), #030712; color: #f8fafc; font-family: Inter, "Helvetica Neue", Arial, sans-serif }
  .label { color: #2dd4bf; font-size: 30px; font-weight: 600 }
  h1 { font-size: ${title.length > 60 ? 64 : 76}px; line-height: 1.12; letter-spacing: -0.02em; font-weight: 800 }
  .brand { font-size: 36px; font-weight: 800 } .brand span { color: #2dd4bf }
</style><p class="label">${esc(label)}</p><h1>${esc(title)}</h1><p class="brand">CodeQuest<span>101</span></p>`;

await mkdir('public/og', { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const draw = async (file, title, label) => {
  await page.setContent(card(title, label));
  await page.screenshot({ path: `public${file}` });
  console.log(file);
};
await draw('/og/default.png', 'See algorithms, system design and machine learning step by step', 'Free interactive visualizations');
for (const { article, image } of publicPages) if (article) await draw(image, article.headline, article.tags.join('  ·  '));
await browser.close();
