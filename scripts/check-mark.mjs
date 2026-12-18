import { chromium } from 'playwright';
import path from 'path';

const MEDIA = String.raw`C:\Users\har33\AppData\Local\Cursor\AgentStores\cursor_agent_stores\bc-93863991-f0b7-432b-a6bc-e7e573793046\files\media`;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 160, height: 160 } });
await page.goto('http://localhost:3000/favicon.svg', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(MEDIA, 'mark-n-check.png') });
await browser.close();
console.log('mark check ok');
