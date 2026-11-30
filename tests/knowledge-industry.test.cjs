const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

function boot() {
  const memory = new Map();
  class CustomEvent { constructor(type) { this.type = type; } }
  const window = { dispatchEvent() {} };
  const localStorage = {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  };
  const context = vm.createContext({ window, localStorage, console, JSON, Math, Number, String, Object, Array, Date, CustomEvent });
  const descriptionLimit = "src/knowledge-description-limit.js";
  vm.runInContext(read(descriptionLimit), context, { filename: descriptionLimit });
  vm.runInContext(read("src/knowledge-industry-store.js"), context, { filename: "knowledge-industry-store.js" });
  return { store: window.BaigeKnowledgeIndustryStore, memory };
}

test("行业知识库后台入口与页面结构", () => {
  const admin = read("admin.html");
  assert.match(admin, /nav-section-label">知识库</);
  assert.match(admin, /data-admin-view="knowledge-industry"[\s\S]{0,120}行业知识库/);
  const js = read("admin.js");
  assert.match(js, /"knowledge-industry": \{ src: "pages\/knowledge-industry\.html\?embed=admin/);

  const html = read("pages/knowledge-industry.html");
  for (const token of ["行业知识库管理", "搜索知识库名称", "智能搜索", "新建知识库", "全部", "我创建的", "12 / 页"]) {
    assert.ok(html.includes(token), token);
  }
  assert.match(html, /id="kiGrid"/);
  assert.match(html, /src\/knowledge-industry-store\.js/);
});

test("种子数据沿用线上行业知识库清单", () => {
  const { store } = boot();
  const list = store.all();
  assert.equal(list.length, 7);
  assert.equal(list[0].name, "船舶绿色转型与减排");
  assert.equal(list[0].count, 2);
  assert.equal(list[5].name, "产业科技与商贸市场知识库");
  assert.equal(list[5].count, 153);
  assert.equal(list[6].name, "行业标准");
});

test("新建、重命名与删除知识库写入本地存储", () => {
  const { store, memory } = boot();
  const item = store.add({ name: "船舶市场与订单跟踪", desc: "跟踪新船订单与船价" });
  assert.equal(item.owner, "系统管理员");
  assert.equal(item.count, 0);
  assert.equal(store.all().length, 8);
  assert.ok(memory.has(store.KEY), "写入 localStorage");

  const updated = store.update(item.id, { name: "船舶市场跟踪", desc: "订单与船价" });
  assert.equal(updated.name, "船舶市场跟踪");
  assert.equal(store.find(item.id).desc, "订单与船价");

  assert.equal(store.remove(item.id), true);
  assert.equal(store.all().length, 7);
  assert.equal(store.remove(item.id), false);
});

test("页面脚本具备搜索、筛选、分页与卡片菜单", () => {
  const js = read("src/knowledge-industry.js");
  assert.match(js, /item\.name\.toLowerCase\(\)\.includes\(keyword\)/);
  assert.match(js, /state\.filter === "mine"/);
  assert.match(js, /Math\.ceil\(list\.length \/ state\.size\)/);
  assert.match(read("pages/knowledge-industry.html"), /data-menu="edit">编辑</);
  assert.match(js, /window\.confirm/);
  assert.match(js, /BaigeKnowledgeIndustryStore/);
});

test("行业知识库停用后可重新启用，旧记录默认为启用", () => {
  const { store, memory } = boot();
  const original = store.find("kb-1");
  assert.equal(original.enabled, true);
  store.update(original.id, { enabled: false });
  assert.equal(store.find(original.id).enabled, false);
  assert.equal(JSON.parse(memory.get(store.KEY))[0].enabled, false);
  assert.equal(store.find(original.id).count, original.count);
  store.update(original.id, { enabled: true });
  assert.equal(store.find(original.id).enabled, true);
});

test("行业知识库新建与更新允许 1000 字，并拒绝更长的描述", () => {
  const { store } = boot();
  const desc = "船".repeat(1000);
  const item = store.add({ name: "千字测试", desc });
  assert.equal(store.find(item.id).desc, desc);
  assert.throws(() => store.add({ name: "超长测试", desc: desc + "舶" }), /1000/);
  assert.throws(() => store.update(item.id, { desc: desc + "舶" }), /1000/);
  assert.equal(store.find(item.id).desc, desc);
  assert.equal(store.update(item.id, { desc: "舶" + desc.slice(1) }).desc.length, 1000);
});
