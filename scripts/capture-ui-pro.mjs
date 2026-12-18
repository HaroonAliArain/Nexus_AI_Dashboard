import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const MEDIA = String.raw`C:\Users\har33\AppData\Local\Cursor\AgentStores\cursor_agent_stores\bc-93863991-f0b7-432b-a6bc-e7e573793046\files\media`;
const BASE = 'http://localhost:3000';

fs.mkdirSync(MEDIA, { recursive: true });

async function shot(page, name) {
  const dest = path.join(MEDIA, name);
  await page.screenshot({ path: dest, fullPage: false });
  console.log(`WROTE ${dest} bytes=${fs.statSync(dest).size}`);
  return dest;
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

// 1) Login (signed out)
await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  sessionStorage.removeItem('NEXUS_UI_SHOT');
  try {
    localStorage.clear();
  } catch {}
});
await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(1500);
await shot(page, 'ui-pro-login.png');

// 2) Shell + overview via DEV shot flag (real components, stub user for visual QA)
await page.evaluate(() => sessionStorage.setItem('NEXUS_UI_SHOT', '1'));
await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(1800);
await shot(page, 'ui-pro-shell.png');
await shot(page, 'ui-pro-overview.png');

await browser.close();
console.log('DONE');
