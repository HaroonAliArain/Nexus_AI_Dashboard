import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const MEDIA = String.raw`C:\Users\har33\AppData\Local\Cursor\AgentStores\cursor_agent_stores\bc-93863991-f0b7-432b-a6bc-e7e573793046\files\media`;
const BASE = 'http://localhost:3000';

fs.mkdirSync(MEDIA, { recursive: true });

function isLogin(page) {
  return page.getByRole('button', { name: /Continue with Google|Sign in with Google/i }).count().then((n) => n > 0);
}

async function shot(page, name) {
  const dest = path.join(MEDIA, name);
  await page.screenshot({ path: dest, fullPage: false });
  const st = fs.statSync(dest);
  console.log(`WROTE ${dest} bytes=${st.size}`);
  return dest;
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(1500);

const signedInInitially = !(await isLogin(page));
console.log(`signedInInitially=${signedInInitially}`);

const results = { login: null, overview: null, chat: null };

if (signedInInitially) {
  // Overview first
  results.overview = await shot(page, 'ui-overview.png');

  // Open Chat via sidebar
  const chatNav = page.getByRole('button', { name: /^Chat$/i }).first();
  if (await chatNav.count()) {
    await chatNav.click();
    await page.waitForTimeout(1200);
  }
  results.chat = await shot(page, 'ui-chat.png');

  // Sign out for login shot
  const signOut = page.getByRole('button', { name: /Sign out/i }).first();
  if (await signOut.count()) {
    await signOut.click();
    await page.waitForTimeout(2000);
  }
}

if (await isLogin(page)) {
  results.login = await shot(page, 'ui-login.png');
} else {
  // Force clear auth and reload for login shot
  await context.clearCookies();
  await page.evaluate(async () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
    try {
      const dbs = await indexedDB.databases?.();
      if (dbs) {
        for (const db of dbs) {
          if (db.name) indexedDB.deleteDatabase(db.name);
        }
      }
    } catch {}
  });
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);
  if (await isLogin(page)) {
    results.login = await shot(page, 'ui-login.png');
  }
}

await browser.close();

console.log('RESULTS ' + JSON.stringify(results));
if (!results.login) {
  console.error('MISSING login screenshot');
  process.exitCode = 2;
}
if (!results.overview || !results.chat) {
  console.error('MISSING overview/chat (no signed-in session in Playwright)');
  process.exitCode = 3;
}
