import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const MEDIA =
  'C:\\Users\\har33\\AppData\\Local\\Cursor\\AgentStores\\cursor_agent_stores\\bc-93863991-f0b7-432b-a6bc-e7e573793046\\files\\media';

fs.mkdirSync(MEDIA, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1200 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(() => sessionStorage.setItem('NEXUS_UI_SHOT', '1'));
await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(1800);

const dest = path.join(MEDIA, 'ui-pro-overview.png');
await page.screenshot({ path: dest, fullPage: false });
console.log(`WROTE ${dest} bytes=${fs.statSync(dest).size}`);

await browser.close();
