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

test("注册视图：四项字段、获取验证码与密码规则提示", () => {
  const html = read("login.html");
  for (const token of ["注册账号", "创建您的百舸平台账号", "获取验证码", "已有账号？", "立即登录", "需包含大小写字母"]) {
    assert.ok(html.includes(token), token);
  }
  assert.match(html, /id="lgRegEmail"/);
  assert.match(html, /id="lgRegPhone"/);
  assert.match(html, /id="lgRegCode"/);
  assert.match(html, /id="lgRegPassword"/);
  assert.match(html, /id="lgRegisterView" hidden/);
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
