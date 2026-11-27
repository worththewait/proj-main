const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const project = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(project, file), "utf8");

function storage() {
  const map = new Map();
  return {
    map,
    localStorage: {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, String(value)),
      removeItem: (key) => map.delete(key),
    },
  };
}

function loadStore(box, policy) {
  const window = {
    BaigePermissions: policy,
    localStorage: box.localStorage,
    addEventListener() {},
    dispatchEvent() {},
  };
  const context = { window, console, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } } };
  vm.createContext(context);
  vm.runInContext(read("src/permission-store.js"), context);
  return window.BaigePermissionStore;
}

test("external applicants use their actual IAM identity and isolate grants from matching legacy emails", () => {
  const box = storage();
  const user = { id: "registered-user", registrationId: "reg-1", nickname: "外网用户", username: "admin@cimtec.net.cn",
    email: "admin@cimtec.net.cn", department: "演示企业 / 技术部", status: "normal" };
  const store = loadStore(box, { externalAccount: user, canApplyForFeatures: true });
  const applicant = store.currentApplicant();
  assert.equal(applicant.accountId, user.id);
  assert.equal(applicant.name, "外网用户");
  assert.equal(applicant.email, user.email);
  assert.equal(applicant.dept, user.department);
  assert.equal(store.applicantKey(applicant), "iam:registered-user");
  assert.equal(store.list(applicant).length, 0);
  const item = { name: "智研通", route: "frontier", child: "智研通" };
  const record = store.create({ name: "伪造", email: "someone@example.com" }, "外网功能申请", [item]);
  assert.equal(record.applicant.accountId, user.id);
  assert.equal(record.applicant.email, user.email);
  assert.equal(store.hasPending(applicant, item.route, item.child), true);
  assert.equal(store.hasPending(user.email, item.route, item.child), false);
  const reviewer = loadStore(box);
  reviewer.review(record.id, { "f:frontier:智研通": "approved" }, "同意");
  const grants = JSON.parse(box.map.get(store.GRANTS_KEY));
  assert.equal(grants["iam:registered-user"]["frontier:智研通"], true);
  assert.equal(grants[user.email], undefined);
  assert.equal(store.isGranted(applicant, "frontier", "智研通"), true);
  assert.equal(store.isGranted(user.email, "frontier", "智研通"), false);
  assert.equal(store.list(applicant).length, 1);
  const reloaded = loadStore(box, { externalAccount: user, canApplyForFeatures: true });
  assert.equal(reloaded.isGranted(reloaded.currentApplicant(), "frontier", "智研通"), true);
  const other = loadStore(box, { externalAccount: { ...user, id: "other-user" }, canApplyForFeatures: true });
  assert.equal(other.list(other.currentApplicant()).length, 0);
  assert.equal(other.isGranted(other.currentApplicant(), "frontier", "智研通"), false);
});

test("external permission center fixes applicant, preselects missing functionality and reopens pending history", () => {
  const box = storage();
  box.localStorage.setItem("baige.permission.viewer", "limingyuan@cimtec.net.cn");
  const policy = { externalAccount: { id: "registered-user", nickname: "注册用户", email: "user@example.test", department: "企业 / 技术部" },
    canApplyForFeatures: true, roleQuery: true, canOpen: route => route === "knowledge" };
  const store = loadStore(box, policy);
  const controls = new Map();
  const events = {};
  const createNode = () => ({ innerHTML: "", textContent: "", value: "", hidden: false, style: {}, dataset: {},
    setAttribute() {}, focus() {}, addEventListener() {} });
  const dialog = {
    ...createNode(), open: false,
    querySelector(selector) {
      if (selector === "#pcPerson" && !dialog.innerHTML.includes('id="pcPerson"')) return null;
      if (!controls.has(selector)) controls.set(selector, createNode());
      return controls.get(selector);
    },
    querySelectorAll(selector) {
      return selector === "[data-pc-panel]" ? ["apply", "mine"].map(tab => {
        const panel = dialog.querySelector(`panel-${tab}`);
        panel.dataset.pcPanel = tab;
        return panel;
      }) : [];
    },
    addEventListener(type, callback) { events[type] = callback; },
    showModal() { dialog.open = true; }, close() { dialog.open = false; },
  };
  const window = { BaigePermissions: policy, BaigePermissionStore: store, localStorage: box.localStorage,
    BaigeAccountProfile: { name: "不应使用的演示管理员", email: "admin@cimtec.net.cn" },
    BaigeUI: { escapeHtml: String, icon: () => "" }, BaigeData: { knowledgeDirectory: { departmentGroups: [] } },
    BaigeFeatureConfig: { catalog: () => [
      { id: "f:knowledge:", route: "knowledge", name: "知识库", description: "" },
      { id: "f:analysis:", route: "analysis", name: "百舸分析", description: "" },
    ] },
  };
  const document = { createElement: () => dialog, body: { append() {} } };
  vm.runInNewContext(read("src/permission-center.js"), { window, document });
  const center = window.BaigePermissionCenter;
  center.open({ route: "analysis", child: "" });
  assert.equal(dialog.querySelector("#pcPerson"), null);
  assert.match(dialog.querySelector("#pcApplicant").innerHTML, /注册用户/);
  assert.doesNotMatch(dialog.querySelector("#pcApplicant").innerHTML, /演示管理员/);
  assert.match(dialog.querySelector("#pcFunctionList").innerHTML, /value="f:analysis:" checked/);
  assert.match(dialog.querySelector("#pcFunctionList").innerHTML, /value="f:knowledge:"\s+disabled/);
  dialog.querySelector("#pcReason").value = "项目需要";
  events.click({ target: { closest: selector => selector === "[data-pc-submit]" ? {} : null } });
  const request = store.list({ accountId: "registered-user" })[0];
  assert.equal(request.applicant.email, "user@example.test");
  assert.equal(request.items[0].route, "analysis");
  center.open({ route: "analysis", child: "" });
  assert.equal(dialog.querySelector("panel-mine").hidden, false);
  assert.equal(dialog.querySelector("panel-apply").hidden, true);
  assert.match(dialog.querySelector("#pcHistory").innerHTML, new RegExp(request.id));
  center.open({ route: "smart-tools", child: "" });
  assert.equal(dialog.querySelector("panel-apply").hidden, false);
  assert.equal(dialog.querySelector("#pcFunctionCount").textContent, "已选 0 项");
});

test("permission applications seed, persist and create pending requests", () => {
  const box = storage();
  const store = loadStore(box);
  const current = store.currentApplicant();
  assert.equal(current.email, "admin@cimtec.net.cn");
  assert.equal(store.list(current.email).length, 2);
  assert.equal(store.hasPending(current.email, "qa", "智能问数"), true);
  const before = store.list().length;
  const record = store.create(current, "需要在前沿工具中检索研究资料", [
    { key: "f:frontier:智研通", type: "function", name: "智研通", route: "frontier", child: "智研通", status: "pending" },
    { key: "d:industry-standard", type: "data", name: "船舶标准知识库", kbId: "industry-standard", scope: "行业", status: "pending" },
  ]);
  assert.equal(store.list().length, before + 1);
  assert.equal(record.status, "pending");
  assert.equal(store.hasPending(current.email, "frontier", "智研通"), true);
  assert.ok(box.map.has("baige.permission.requests.v1"));
});

test("approving one item grants only that function and keeps partial status", () => {
  const box = storage();
  const store = loadStore(box);
  const current = store.currentApplicant();
  const pending = store.list(current.email).find((item) => item.id === "AP20261102001");
  assert.ok(pending);
  const decisions = {};
  pending.items.forEach((item) => { decisions[item.key] = item.type === "function" ? "approved" : "rejected"; });
  const updated = store.review(pending.id, decisions, "功能通过，知识库暂不开放", "系统管理员");
  assert.equal(updated.status, "partial");
  assert.equal(store.hasPending(current.email, "qa", "智能问数"), false);
  const grants = JSON.parse(box.map.get("baige.permission.grants.v1"));
  assert.equal(grants[current.email]["qa:智能问数"], true);
  assert.equal(grants[current.email]["enterprise-qa"], undefined);
});

test("approved function grants are visible to the shared permission check", () => {
  const box = storage();
  const store = loadStore(box);
  const current = store.currentApplicant();
  const pending = store.list(current.email).find((item) => item.id === "AP20261102001");
  store.review(pending.id, { "f:qa:智能问数": "approved", "d:enterprise-qa": "approved" }, "同意", "系统管理员");
  box.localStorage.setItem("baige.account.email", current.email);
  const window = { localStorage: box.localStorage, BaigeAccountProfile: current };
  const context = { window, console };
  vm.createContext(context);
  vm.runInContext(read("src/data.js"), context);
  assert.equal(window.BaigePermissions.canOpen("qa", "智能问数"), true);
  assert.equal(window.BaigePermissions.canOpen("frontier", "智研通"), false);
});

test("permission center can switch between simulated people and their grants", () => {
  const box = storage();
  const store = loadStore(box);
  const people = store.people();
  assert.equal(people.length, 5);
  assert.equal(store.applicantFor("limingyuan@cimtec.net.cn").name, "李明远");
  assert.equal(store.isGranted("wangzhenguo@cimtec.net.cn", "qa", "智能问数"), false);
  assert.equal(store.isGranted("admin@cimtec.net.cn", "qa", "智能问数"), false);
  assert.equal(store.isGranted("limingyuan@cimtec.net.cn", "qa", "智能问数"), false);
  const html = read("src/permission-center.js");
  assert.match(html, /id="pcPerson"/);
  assert.match(html, /function switchViewer/);
  assert.match(html, /store\.isGranted\(viewer,/);
  assert.match(html, /let activeTab = "mine"/);
  assert.match(html, /data-pc-apply/);
  assert.match(html, /data-pc-back/);
  assert.match(html, /showTab\(requested && !alreadyPending \? "apply" : "mine"\)/);
  assert.match(html, /function resultGroupsHtml/);
  assert.match(html, /pc-result-group/);
  assert.match(html, /pc-result-data-group/);
  assert.doesNotMatch(html, /pc-result-type/);
  assert.match(html, /data-pc-select-all/);
  assert.match(html, /<h2>权限申请<\/h2>/);
  assert.match(html, /function departmentKnowledgeBases/);
  assert.match(html, /data\.knowledgeDirectory\?\.departmentGroups/);
  assert.match(html, /scope: "部门"/);
  assert.match(html, /只能申请部门知识库/);
  assert.match(html, /pcSelectAllFunctions/);
  assert.match(read("permission-center.css"), /\.pc-function-actions/);
  assert.doesNotMatch(read("src/pages/permission-review.js"), /pr-item-name"><em/);
});

test("permission center and admin review are wired into the platform", () => {
  const index = read("index.html");
  const account = read("src/account.js");
  const admin = read("admin.html");
  const adminJs = read("admin.js");
  assert.match(index, /permission-store\.js/);
  assert.match(index, /permission-center\.js/);
  assert.match(index, /permission-center\.css/);
  assert.match(account, /\["permission", "shield", "权限申请"\]/);
  assert.match(account, /BaigePermissionCenter\?\.open/);
  assert.match(admin, /data-admin-view="access"/);
  assert.match(admin, />权限审核</);
  assert.match(adminJs, /permission-review\.html/);
  const reviewJs = read("src/pages/permission-review.js");
  assert.match(reviewJs, /request\.status !== "pending"/);
  assert.match(reviewJs, /\$\{readonly \? "查看" : "审核"\}权限申请/);
  assert.match(reviewJs, /is-readonly/);
  assert.match(reviewJs, /actionIcons/);
  assert.match(reviewJs, /pr-action-icon/);
  assert.match(reviewJs, /\$\{reviewed \? "查看" : "审核"\}/);
  assert.ok(fs.existsSync(path.join(project, "pages/permission-review.html")));
});
