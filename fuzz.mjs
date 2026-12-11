import fs from 'node:fs';
import path from 'node:path';
import { JSDOM, ResourceLoader, VirtualConsole } from 'jsdom';

const ROOT = '/workspace/Dianmao';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
class LocalFiles extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return Promise.resolve(Buffer.from(''));
    if (f.endsWith('.css')) return Promise.resolve(Buffer.from(''));
    return Promise.resolve(fs.readFileSync(f));
  }
}
const vc = new VirtualConsole();
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', resources: new LocalFiles(), pretendToBeVisual: true, virtualConsole: vc });
const { window } = dom;
const doc = window.document;
await new Promise(res => { if (doc.readyState === 'complete') return res(); window.addEventListener('load', res); });
await sleep(150);
const DM = window.DM, U = DM.util;
const $ = (s) => doc.querySelector(s);
const T = U.todayKey();

/* 模拟一个用了几周的真实库：3 个系列 + 若干一次性任务 + 已完成/已放弃/挪走 */
DM.store.clearAll();
const sids = [];
sids.push(DM.repeat.create({ startDate: U.addDays(T, -25), rule: { freq: 'daily', interval: 1 }, template: { title: '吃药', start: '08:00', duration: 15, domain: 'health' } }));
sids.push(DM.repeat.create({ startDate: U.addDays(T, -25), rule: { freq: 'weekly', interval: 1, weekdays: [1, 3, 5] }, template: { title: '健身', start: '19:00', duration: 60, domain: 'health' } }));
sids.push(DM.repeat.create({ startDate: U.addDays(T, -25), rule: { freq: 'monthly', interval: 1, monthDay: 15 }, template: { title: '交房租', start: '10:00', duration: null, domain: 'misc' } }));
DM.repeat.ensure(U.addDays(T, -40), U.addDays(T, 10));
DM.store.save();

/* 各种人为操作 */
const all = DM.store.all().tasks;
all.forEach((t, i) => {
  const m = i % 7;
  if (m === 0) { t.done = true; t.doneAt = Date.now(); }
  if (m === 1) { t.dropped = true; t.autoDropped = true; }
});
// 把一条挪到别的日子
const mv = all.find(t => t.title === '健身');
if (mv) { const from = mv.date; mv.date = U.addDays(from, 1); mv.movedFrom = from; }
// 跳掉一天吃药
DM.repeat.detach(sids[0], U.addDays(T, -5));
DM.store.save();

function check(setting, label) {
  DM.store.saveSettings({ showDone: setting });
  const rows = [];
  for (let i = -30; i <= 12; i++) {
    const d = U.addDays(T, i);
    DM.day.go(d);
    const list = DM.store.tasksOn(d);
    const nodes = doc.querySelectorAll('#blocks > *').length;
    const e = $('#emptyHint');
    const compass = !e.hidden && !e.classList.contains('quiet');
    // 按规则，这天「应该」有几件重复
    const want = DM.repeat.list().filter(s => DM.repeat.match(s, d) && (s.exdates || []).indexOf(d) < 0).length;
    const got = list.filter(t => t.seriesId).length;
    if (compass && (want > 0 || list.length > 0)) rows.push(d + ' 罗盘可见(task=' + list.length + ',want=' + want + ')');
    if (list.length > 0 && nodes === 0 && e.hidden) rows.push(d + ' 有任务但空白(task=' + list.length + ')');
    if (want > 0 && got === 0 && DM.store.ghostsOn(d).length === 0) rows.push(d + ' 规则命中但没实例');
  }
  console.log(label, rows.length ? '\n  ' + rows.join('\n  ') : '✅ 无异常');
}

check(true, 'showDone=on');
check(false, 'showDone=off');
process.exit(0);
