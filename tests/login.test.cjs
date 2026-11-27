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
  assert.match(js, /window\.location\.href = "\.\/index\.html"/);
  assert.match(js, /showView\("register"\)|showView\("login"\)/);
});

test("退出登录后可前往登录页", () => {
  const js = read("src/account.js");
  assert.match(js, /data-account-goto-login/);
  assert.match(js, /window\.location\.href = "\.\/login\.html"/);
  const html = read("login.html");
  assert.match(html, /id="lgToLogin"/);
});
