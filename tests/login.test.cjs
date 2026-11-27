const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("登录页结构：品牌区、双登录方式、记住我与注册入口", () => {
  const html = read("login.html");
  for (const token of ["欢迎使用百舸", "行业大数据平台", "手机号登录", "邮箱登录", "记住我", "忘记密码?", "立即注册", "还没有账号？"]) {
    assert.ok(html.includes(token), token);
  }
  assert.match(html, /assets\/baige-logo\.svg/);
  assert.match(html, /login\.css\?v=/);
  assert.match(html, /src\/login\.js\?v=/);
  assert.match(html, /id="lgCaptchaArt"/);
  assert.match(html, /data-mode-only="email"/);
  assert.match(html, /data-mode-only="phone" hidden/);
});

test("注册视图：按方案 B 排序，分账号信息与企业信息两段", () => {
  const html = read("login.html");
  for (const token of ["注册账号", "创建您的百舸平台账号", "账号信息", "企业信息", "获取验证码", "已有账号？", "立即登录", "需包含大小写字母", "请输入企业名称", "请输入部门名称"]) {
    assert.ok(html.includes(token), token);
  }
  // 字段顺序：邮箱 → 密码 → 手机号 → 验证码 → 企业 → 部门 → 协议
  const order = ["lgRegEmail", "lgRegPassword", "lgRegPhone", "lgRegCode", "lgRegOrg", "lgRegDept", "lgAgree"];
  const positions = order.map((id) => html.indexOf(`id="${id}"`));
  positions.forEach((pos, index) => assert.ok(pos > 0, `${order[index]} 未出现`));
  assert.deepEqual(positions.slice().sort((a, b) => a - b), positions, "字段顺序应为 邮箱/密码/手机号/验证码/企业/部门/协议");
  assert.match(html, /<input id="lgRegOrg" name="org" type="text" maxlength="40"/);
  assert.match(html, /<input id="lgRegDept" name="dept" type="text" maxlength="30"/);
  assert.doesNotMatch(html, /lg-select/, "企业与部门为手填，不使用下拉");
  assert.match(html, /我已阅读并同意/);
  assert.match(html, /data-doc="terms"/);
  assert.match(html, /data-doc="privacy"/);
  assert.match(html, /id="lgRegisterView" hidden/);
});

test("协议未勾选时拦截注册并提示", () => {
  const js = read("src/login.js");
  assert.match(js, /请先阅读并同意用户协议和隐私政策/);
  assert.match(js, /#lgAgree/);
  assert.match(js, /用户协议内容待接入/);
  assert.match(js, /隐私政策内容待接入/);
});

test("企业与部门为手填必填项，不做联动下拉", () => {
  const js = read("src/login.js");
  assert.doesNotMatch(js, /ORGS = \[/, "不应保留企业候选常量");
  assert.doesNotMatch(js, /fillDeptOptions/, "不应保留下拉联动");
  assert.match(js, /setError\("regOrg", "请输入企业名称"\)/);
  assert.match(js, /setError\("regDept", "请输入部门名称"\)/);
  assert.match(js, /企业名称至少 2 个字/);
  assert.match(js, /部门名称至少 2 个字/);
});

test("脚本具备验证码、倒计时、校验与跳转", () => {
  const js = read("src/login.js");
  assert.match(js, /EMAIL_RE = \/\^\[\\w\.\+-\]\+@/);
  assert.match(js, /PHONE_RE = \/\^1\[3-9\]\\d\{9\}\$\//);
  assert.match(js, /function renderCaptcha/);
  assert.match(js, /s 后重发/);
  assert.match(js, /passwordStrength/);
  assert.match(js, /baige\.login\.remember/);
  assert.match(js, /index\.html\?iam-account=\$\{encodeURIComponent\(result\.userId\)\}/);
  assert.match(js, /showView\("register"\)|showView\("login"\)/);
});

test("退出登录后可前往登录页", () => {
  const js = read("src/account.js");
  assert.match(js, /data-account-goto-login/);
  assert.match(js, /window\.location\.href = "\.\/login\.html"/);
  const html = read("login.html");
  assert.match(html, /id="lgToLogin"/);
});

function loginHarness(api, location = {}) {
  const vm = require('node:vm');
  const nodes = new Map();
  function node(selector) {
    if (!nodes.has(selector)) {
      const handlers = {};
      nodes.set(selector, {
        value: '', checked: false, hidden: false, disabled: false, textContent: '', innerHTML: '', type: 'password', dataset: {},
        classList: { toggle() {} }, setAttribute() {}, focus() {}, closest() { return null; },
        addEventListener(type, handler) { handlers[type] = handler; },
        emit(type) { return handlers[type]?.({ preventDefault() {}, target: this }); },
      });
    }
    return nodes.get(selector);
  }
  const storage = new Map();
  const session = new Map([['baige.iam.client-account', 'previous-account']]);
  const actors = [];
  const document = { querySelector: node, querySelectorAll() { return []; } };
  const window = {
    location: { hash: '', href: '', ...location },
    BaigeRegistration: api,
    BaigeIamStore: { setActor: id => actors.push(id) },
    sessionStorage: { removeItem: key => session.delete(key) },
  };
  const context = { document, window, history: { replaceState() {} }, localStorage: {
    getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  }, setTimeout() { return 1; }, clearTimeout() {}, setInterval() { return 1; }, clearInterval() {}, Math, String, Object, Array };
  vm.runInNewContext(read('src/login.js'), context);
  return { node, window, actors, session };
}

test('注册申请提交与手机号验证码绑定，成功后清除验证码', async () => {
  const calls = [];
  const h = loginHarness({ submit: async data => calls.push(data) });
  const n = h.node;
  n('#lgRegEmail').value = 'user@example.com';
  n('#lgRegPassword').value = 'Password1!';
  n('#lgRegPhone').value = '13800138000';
  n('#lgSendRegCode').emit('click');
  const code = h.window.BaigeLoginPage.state.regCode;
  n('#lgRegCode').value = code;
  n('#lgRegOrg').value = '测试企业';
  n('#lgRegDept').value = '测试部门';
  n('#lgAgree').checked = true;
  n('#lgRegPhone').value = '13900139000';
  n('#lgRegPhone').emit('input');
  n('#lgRegCode').value = code;
  await n('#lgRegisterForm').emit('submit');
  assert.equal(calls.length, 0);
  n('#lgSendRegCode').emit('click');
  n('#lgRegCode').value = h.window.BaigeLoginPage.state.regCode;
  await n('#lgRegisterForm').emit('submit');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].phone, '13900139000');
  assert.equal(calls[0].organizationName, '测试企业');
  assert.equal(calls[0].departmentName, '测试部门');
  assert.equal(h.window.BaigeLoginPage.state.regCode, '');
  assert.equal(n('#lgEmail').value, 'user@example.com');
  assert.match(n('#lgToast').textContent, /申请已提交，审核通过后将短信通知你/);
});

test('登录只允许认证通过的账号进入，待审核或未知账号保留登录页', async () => {
  let result = null;
  const h = loginHarness({ login: async () => { if (result instanceof Error) throw result; return result; } });
  const n = h.node;
  n('#lgEmail').value = 'person@example.com';
  n('#lgPassword').value = 'Password1!';
  n('#lgCaptcha').value = h.window.BaigeLoginPage.state.captcha.answer;
  await n('#lgLoginForm').emit('submit');
  assert.equal(h.window.location.href, '');
  assert.match(n('#lgToast').textContent, /未找到注册账号/);
  result = new Error('审核中');
  await n('#lgLoginForm').emit('submit');
  assert.equal(h.window.location.href, '');
  assert.match(n('#lgToast').textContent, /审核中/);
  result = { userId: 'user a&b' };
  await n('#lgLoginForm').emit('submit');
  assert.equal(h.window.location.href, './index.html?iam-account=user%20a%26b');
});

test('本机演示账号登录后切回管理员并打开注册申请', async () => {
  for (const location of [{ protocol: 'file:' }, { protocol: 'http:', hostname: '127.0.0.1' }]) {
    const h = loginHarness({ login() { assert.fail('管理员走本机演示入口'); } }, location);
    h.node('#lgEmail').value = 'admin';
    h.node('#lgPassword').value = 'wrong';
    h.node('#lgCaptcha').value = h.window.BaigeLoginPage.state.captcha.answer;
    await h.node('#lgLoginForm').emit('submit');
    assert.equal(h.window.location.href, '');
    assert.match(h.node('[data-error="password"]').textContent, /管理员密码不正确/);

    h.node('#lgPassword').value = 'admin';
    h.node('#lgCaptcha').value = '';
    await h.node('#lgLoginForm').emit('submit');
    assert.equal(h.actors.length, 0);
    h.node('#lgCaptcha').value = h.window.BaigeLoginPage.state.captcha.answer;
    await h.node('#lgLoginForm').emit('submit');
    assert.equal(h.window.location.href, './admin.html#registrations');
    assert.deepEqual(h.actors, ['iam-admin']);
    assert.equal(h.session.has('baige.iam.client-account'), false);
  }
});

test('普通网站域名保留邮箱登录规则，不启用本机演示管理员', async () => {
  const h = loginHarness({}, { protocol: 'https:', hostname: 'platform.example.test' });
  h.node('#lgEmail').value = 'admin';
  h.node('#lgPassword').value = 'admin';
  h.node('#lgCaptcha').value = h.window.BaigeLoginPage.state.captcha.answer;
  await h.node('#lgLoginForm').emit('submit');
  assert.equal(h.window.location.href, '');
  assert.equal(h.actors.length, 0);
  assert.match(h.node('[data-error="email"]').textContent, /邮箱格式不正确/);
});
