const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

function boot() {
  const memory = new Map();
  class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  const localStorage = {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  };
  // 数据层通过 window.localStorage 读写，测试里把模拟存储挂到同一个对象上。
  const window = { dispatchEvent() {}, localStorage };
  const context = vm.createContext({ window, localStorage, console, JSON, Math, Number, String, Object, Array, Date, CustomEvent });
  const descriptionLimit = "src/knowledge-description-limit.js";
  vm.runInContext(read(descriptionLimit), context, { filename: descriptionLimit });
  vm.runInContext(read("src/knowledge-department-store.js"), context, { filename: "knowledge-department-store.js" });
  return { store: window.BaigeKnowledgeDepartmentStore, memory };
}

test("部门知识库后台入口与页面结构", () => {
  const admin = read("admin.html");
  assert.match(admin, /data-admin-view="knowledge-industry"[\s\S]{0,400}data-admin-view="knowledge-department"[\s\S]{0,160}部门知识库/);
  const js = read("admin.js");
  assert.match(js, /"knowledge-department": \{ src: "pages\/knowledge-department\.html\?embed=admin/);

  const html = read("pages/knowledge-department.html");
  for (const token of ["部门知识库管理", "搜索知识库名称", "智能搜索", "全部部门", "全部收起", "新建知识库", "所属部门", "选择图标", "问答权限"]) {
    assert.ok(html.includes(token), token);
  }
  assert.match(html, /id="kdGroups"/);
  assert.match(html, /src\/knowledge-department-store\.js/);
});

test("种子数据按部门分组，部门顺序跟随清单", () => {
  const { store } = boot();
  const groups = store.groups();
  assert.equal(groups.map((group) => group.dept).join(","), "科技部门,经济研究中心,情报研究所");
  assert.equal(groups.map((group) => group.count).join(","), "2,2,1");
  assert.equal(store.all().length, 5);

  const counts = store.counts();
  assert.equal(counts["科技部门"], 2);
  assert.equal(counts["技术经济中心"], 0);
  assert.equal(store.DEPTS.length, 5);
  assert.equal(store.ORG, "中国船舶综合经济技术研究院");
});

test("新建知识库归入指定部门，改名与删除同步分组", () => {
  const { store, memory } = boot();
  const item = store.add({ name: "技术经济评价知识库", dept: "技术经济中心", desc: "评价方法与参数", icon: "chart", tone: "amber" });
  assert.equal(item.dept, "技术经济中心");
  assert.equal(item.owner, "系统管理员");
  assert.equal(item.count, 0);
  assert.ok(memory.has(store.KEY), "写入 localStorage");
  assert.equal(store.groups().map((group) => group.dept).pop(), "技术经济中心");

  store.update(item.id, { name: "技术经济评价", dept: "经济研究中心" });
  assert.equal(store.find(item.id).name, "技术经济评价");
  assert.equal(store.groups().find((group) => group.dept === "技术经济中心"), undefined, "原部门不再成组");
  assert.equal(store.groups().find((group) => group.dept === "经济研究中心").count, 3);

  store.remove(item.id);
  assert.equal(store.all().length, 5);
  assert.equal(store.find(item.id), null);
});

test("问答权限：默认全部人员，部分人员保存人员与部门范围", () => {
  const { store } = boot();
  const item = store.find("kbd-3");
  assert.equal(item.qaScope, "all");

  store.update("kbd-3", { qaScope: "part", qaPersons: ["p2", "p4"], qaDepts: ["情报研究所"] });
  const saved = store.find("kbd-3");
  assert.equal(saved.qaScope, "part");
  assert.equal(saved.qaPersons.join(","), "p2,p4");
  assert.equal(saved.qaDepts.join(","), "情报研究所");
  assert.equal(store.PEOPLE.length, 6);
});

test("部门知识库停用后仍保留分组和问答配置，并允许重新启用", () => {
  const { store, memory } = boot();
  const original = store.find("kbd-4");
  assert.equal(original.enabled, true);
  store.update(original.id, { enabled: false });
  assert.equal(store.find(original.id).enabled, false);
  assert.equal(JSON.parse(memory.get(store.KEY)).find(item => item.id === original.id).enabled, false);
  assert.equal(store.groups().find(group => group.dept === original.dept).count, 2);
  assert.equal(store.find(original.id).qaPersons.join(","), original.qaPersons.join(","));
  store.update(original.id, { enabled: true });
  assert.equal(store.find(original.id).enabled, true);
});

test("部门知识库统一验证 1000 字描述，其他编辑保留旧版超长原描述", () => {
  const { store } = boot();
  const desc = "船".repeat(1000);
  const item = store.add({ name: "千字测试", dept: "技术经济中心", desc });
  assert.equal(store.find(item.id).desc, desc);
  assert.throws(() => store.add({ name: "超长测试", desc: desc + "舶" }), /1000/);
  assert.throws(() => store.update(item.id, { desc: desc + "舶" }), /1000/);
  assert.equal(store.update(item.id, { desc: "舶" + desc.slice(1) }).desc.length, 1000);
  store.save(store.all().map(row => row.id === item.id ? { ...row, desc: desc + "舶" } : row));
  store.update(item.id, { enabled: false });
  assert.equal(store.find(item.id).desc, desc + "舶");
});

test("页面脚本具备部门筛选、分组收起、图标选择与问答权限", () => {
  const js = read("src/knowledge-department.js");
  assert.match(js, /state\.depts\.has\(item\.dept\)/);
  assert.match(js, /state\.collapsed\.add\(dept\)/);
  assert.match(js, /全部收起|全部展开/);
  assert.match(js, /fillDeptOptions/);
  assert.match(js, /data-icon-key/);
  assert.match(js, /data-scope-person/);
  assert.match(js, /请选择授权范围/);
  assert.match(js, /qaScope: state\.qaDraft\.scope/);
  assert.match(js, /BaigeKnowledgeDepartmentStore/);
});
