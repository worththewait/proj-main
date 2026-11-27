const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("global AI ball is wired into the shell with current routes", () => {
  const html = read("index.html");
  const script = read("src/ai-ball.js");
  const account = read("src/account.js");

  assert.match(html, /ai-ball\.css\?v=20261103-quick-center/);
  assert.match(html, /ai-ball\.js\?v=/);
  assert.match(html, /account\.js\?v=[\w-]+"/);
  assert.match(html, /home-directory-icons\.js\?v=[\w-]+"/);

  assert.match(script, /qb-entries/);
  assert.match(script, /qb-pos/);
  assert.match(script, /MAX_ENTRIES = 6/);
  assert.doesNotMatch(script, /fixedEntries|QB_FIXED/);
  assert.match(script, /知识与研究/);
  assert.match(script, /工具与平台/);
  assert.match(script, /BaigePermissions\?\.canOpen/);
  assert.match(script, /home-directory-icons|BaigeDirectoryIcons/);
  assert.match(script, /qa:对话/);
  assert.match(script, /标准编制/);
  assert.match(script, /专利编制/);
  assert.match(script, /文献伴读/);
  assert.match(script, /文档翻译/);
  assert.match(script, /纠错校对/);
  assert.match(script, /PPT生成/);
  assert.match(script, /function openSettings/);
  assert.match(script, /function openQuickQa/);
  assert.match(script, /window\.BaigeAiBall = Object\.freeze/);
  assert.match(script, /data-tone/);
  assert.match(read("ai-ball.css"), /\[data-tone="purple"\]/);
  assert.match(read("ai-ball.css"), /\[data-tone="teal"\]/);
  assert.doesNotMatch(script, /qbManage|qb-manage/);
  assert.doesNotMatch(read("ai-ball.css"), /qb-manage/);

  assert.match(account, /快捷入口设置/);
  assert.match(account, /window\.BaigeAiBall\?\.openSettings\(\)/);
});

function ballHarness({ external = true, preview = false } = {}) {
  const vm = require('node:vm');
  const nodes = [];
  const callbacks = {};
  const mem = new Map();
  const apply = [];
  const opened = new Set();
  const pending = new Set();
  let account = external ? { id: 'external/1', email: 'new@example.com' } : null;
  function element() {
    const handlers = {};
    const children = new Map();
    return {
      handlers, style: {}, hidden: false, open: false, innerHTML: '', textContent: '', value: '',
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {}, addEventListener(type, fn) { handlers[type] = fn; }, append() {}, contains() { return false; },
      querySelector(key) { if (!children.has(key)) children.set(key, element()); return children.get(key); },
      querySelectorAll() { return []; }, getBoundingClientRect() { return {left: 0, top: 100, bottom: 152, width: 52}; },
      showModal() { this.open = true; }, close() { this.open = false; }, focus() {}, insertAdjacentHTML(_, value) { this.innerHTML += value; }, remove() {},
      emit(type, event = {}) { return handlers[type]?.(event); },
    };
  }
  const document = { body: {append(node) { nodes.push(node); }}, createElement: element, addEventListener() {} };
  const policy = {
    roleQuery: (external || preview) ? 'iam-account=1' : '', get externalAccount() { return account; }, canApplyForFeatures: !preview,
    canOpen(route, child) { return opened.has(`${route}:${child || ''}`); },
  };
  const window = {
    BaigePermissions: policy,
    BaigeData: { navigation: [{id:'qa', label:'问答', icon:'chat', children:['对话'], subnav:true}, {id:'writing', label:'写作', icon:'pen'}], tools: [], knowledgeBases: [] },
    BaigeUI: { icon() { return ''; } },
    BaigePermissionCenter: { open(value) { apply.push(value); } },
    BaigePermissionStore: {
      currentApplicant() { return account ? { accountId: account.id, email: account.email } : { email: 'legacy@example.com' }; },
      hasPending(applicant, route, child) { return pending.has(`${applicant.accountId || applicant.email}:${route}:${child}`); },
      subscribe(fn) { callbacks.permission = fn; },
    },
    BaigeIamStore: { subscribe(fn) { callbacks.iam = fn; } },
    addEventListener() {}, setTimeout(fn) { fn(); }, innerWidth: 1000, innerHeight: 700, location: {hash:''},
  };
  const localStorage = { getItem: key => mem.get(key) || null, setItem: (key,value) => mem.set(key,value) };
  vm.runInNewContext(read('src/ai-ball.js'), { window, document, localStorage, Map, Set, Math, Number, String, JSON, Boolean, Array, encodeURIComponent });
  return {window, nodes, callbacks, mem, apply, opened, pending, setAccount(value) { account = value; }};
}

test('外部账号可以看到并申请未开通的快捷功能，权限变化实时生效', () => {
  const h = ballHarness();
  const [ball, panel, qa] = h.nodes;
  assert.ok(ball);
  assert.match(panel.innerHTML, /待申请/);
  panel.emit('click', {target:{closest() { return {dataset:{qbItem:'qa:对话'}}; }}});
  assert.equal(qa.hidden, true);
  assert.equal(h.apply[0].route, 'qa');
  h.pending.add('external/1:writing:');
  h.callbacks.permission();
  assert.match(panel.innerHTML, /审核中/);
  panel.emit('click', {target:{closest() { return {dataset:{qbItem:'writing:'}}; }}});
  assert.equal(h.apply[1], null);
  h.opened.add('qa:对话');
  h.callbacks.permission();
  h.window.BaigeAiBall.openQuickQa();
  assert.equal(qa.hidden, false);
  h.opened.delete('qa:对话');
  // 在未收到更新事件前发送也须重新检查权限。
  qa.querySelector('#qbInput').value = '测试';
  qa.querySelector('#qbSend').emit('click');
  assert.equal(qa.hidden, true);
  assert.equal(h.apply.length, 3);
  h.setAccount(null);
  h.callbacks.iam();
  assert.equal(ball.hidden, true);
});

test('快捷设置与位置按外部账号隔离，旧权限预览保持隐藏', () => {
  const h = ballHarness();
  h.window.BaigeAiBall.openSettings();
  const settings = h.nodes[3];
  settings.emit('click', {target:{closest(selector) { return selector === '#qbSettingsSave' ? {} : null; }}});
  assert.ok(h.mem.has('qb-entries:external%2F1'));
  assert.equal(h.mem.has('qb-entries'), false);
  const preview = ballHarness({external:false, preview:true});
  assert.equal(preview.nodes.length, 0);
});
