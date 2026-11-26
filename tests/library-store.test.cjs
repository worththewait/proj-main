const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createStore(storage = new Map(), accounts = [], clock = Date) {
  const window = {
    addEventListener() {},
    dispatchEvent() {},
    BaigeIamStore: { users: () => accounts },
  };
  const context = {
    window,
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    CustomEvent: class {
      constructor(type, options) { this.type = type; this.detail = options?.detail; }
    },
    Date: clock,
    console,
  };
  window.localStorage = context.localStorage;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/library-data.js"), "utf8"), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/library-store.js"), "utf8"), context);
  return { store: window.BaigeLibraryStore, storage };
}

test("document grants follow platform account IDs and departments across reloads", () => {
  const accounts = [
    { id: "u-first", nickname: "同名用户", department: "新闻部", status: "normal" },
    { id: "u-second", nickname: "同名用户", department: "新闻部", status: "normal" },
    { id: "u-disabled", nickname: "停用用户", department: "新闻部", status: "disabled" },
  ];
  const { store, storage } = createStore(new Map(), accounts);
  const doc = store.loadDocs().find((item) => item.accessMode === "limited");
  const end = new Date(Date.now() + 7 * 86400000).toISOString();
  const account = store.readerForAccount("u-first");
  assert.equal(account.dept, "新闻部");
  assert.equal(store.readerForAccount("u-disabled"), null);
  assert.ok(store.authorizationDepartments().includes(account.dept));
  assert.ok(store.peopleForDept(account.dept).some((person) => person.id === account.id));
  store.setGrantMode([doc.id], "person", account.id, "public", 4, end);
  assert.equal(store.documentRights(doc, account.dept, account.id).download.expiresAt, end);
  assert.equal(store.documentRights(doc, account.dept, "u-second").download, null);
  assert.equal(store.documentRights(doc, "技术部", account.id).download, null);
  store.setGrantMode([doc.id], "dept", account.dept, "public", 4, end);
  const fresh = createStore(storage, accounts).store;
  assert.equal(fresh.documentRights(fresh.getDoc(doc.id), account.dept, "u-second").download.expiresAt, end);
  fresh.clearPermissions([doc.id], "dept", account.dept);
  assert.equal(fresh.documentRights(fresh.getDoc(doc.id), account.dept, "u-second").download, null);
  assert.equal(fresh.documentRights(fresh.getDoc(doc.id), account.dept, "u-second").history[0].status, "revoked");
});

test("received rights keep public reading separate from a timed personal download", () => {
  const { store } = createStore();
  const dept = "动力研究院";
  const user = "power-1";
  const doc = store.loadDocs().find((item) => item.accessMode === "public" && item.ownerDept !== dept);
  const until = new Date(Date.now() + 86400000).toISOString();
  assert.equal(store.documentRights(doc, dept, user).received, false);
  store.setGrantMode([doc.id], "person", user, "limited", 4, until);
  const rights = store.documentRights(doc, dept, user);
  assert.equal(rights.read.source, "public");
  assert.equal(rights.read.expiresAt, null);
  assert.equal(rights.download.source, "person");
  assert.equal(rights.download.expiresAt, until);
  assert.equal(rights.received, true);
  assert.equal(store.documentRights(doc, dept, "power-2").download, null);
});

test("limited grants inherit the longest live term and retain scoped expiration and withdrawal history", () => {
  const { store, storage } = createStore();
  const dept = "动力研究院";
  const user = "power-1";
  const doc = store.loadDocs().find((item) => item.accessMode === "limited" && item.ownerDept !== dept);
  const later = new Date(Date.now() + 2 * 86400000).toISOString();
  const earlier = new Date(Date.now() + 86400000).toISOString();
  store.setGrantMode([doc.id], "dept", dept, "public", 4, later);
  store.setGrantMode([doc.id], "person", user, "public", 4, earlier);
  assert.equal(store.documentRights(doc, dept, user).read.expiresAt, later);
  assert.equal(store.documentRights(doc, dept, user).download.source, "dept");
  store.clearPermissions([doc.id], "dept", dept);
  assert.equal(store.documentRights(doc, dept, user).download.expiresAt, earlier);
  assert.equal(store.documentRights(doc, dept, "power-2").read, null);
  assert.equal(store.documentRights(doc, dept, user).history[0].status, "revoked");
  const expired = new Date(Date.now() - 86400000).toISOString();
  store.updateDoc(doc.id, { personPermissionExpiry: { [user]: expired } });
  store.purgeExpired();
  const rights = store.documentRights(doc, dept, user);
  assert.equal(rights.download, null);
  assert.ok(rights.history.some((record) => record.status === "expired" && record.endedAt === expired));
  assert.equal(store.documentRights(doc, dept, "power-2").history.length, 1);
  assert.equal(store.documentRights(doc, "国际航运研究中心", "intl-1").history.length, 0);
  const reloaded = createStore(storage).store;
  assert.equal(reloaded.documentRights(reloaded.getDoc(doc.id), dept, user).history.length, 2);
});

test("staggered grants expire independently and restore the publication default immediately", () => {
  const dept = "动力研究院";
  const person = "power-1";
  const start = Date.parse("2026-11-25T01:00:00Z");
  const first = start + 86400000;
  const second = first + 86400000;
  let now = start;
  class TestClock extends Date { static now() { return now; } }

  for (const accessMode of ["public", "limited"]) {
    for (const departmentFirst of [true, false]) {
      now = start;
      const { store } = createStore(new Map(), [], TestClock);
      const doc = store.loadDocs().find((item) => item.accessMode === accessMode && item.ownerDept !== dept);
      const mode = accessMode === "limited" ? "public" : "limited";
      const until = (time) => new Date(time).toISOString();
      store.setGrantMode([doc.id], "dept", dept, mode, 4, until(departmentFirst ? first : second));
      store.setGrantMode([doc.id], "person", person, mode, 4, until(departmentFirst ? second : first));

      now = first - 1;
      assert.equal(store.documentRights(doc, dept, person).download.expiresAt, until(second));
      now = first;
      assert.equal(store.effectiveLevel(doc, dept), departmentFirst ? 3 : 4);
      assert.equal(store.effectiveAccessLevel(doc, dept, person), 4);
      assert.equal(store.documentRights(doc, dept, person).download.source, departmentFirst ? "person" : "dept");
      assert.equal(Boolean(store.documentRights(doc, dept, "power-2").download), !departmentFirst);

      now = second;
      assert.equal(store.effectiveLevel(doc, dept), 3);
      assert.equal(store.effectiveAccessLevel(doc, dept, person), 3);
      assert.equal(store.documentRights(doc, dept, person).download, null);
      assert.equal(Boolean(store.documentRights(doc, dept, person).read), accessMode === "public");
      assert.equal(store.isTrialAccess(doc, dept, person), accessMode === "limited");
      assert.equal(store.purgeExpired(), 2);
      assert.equal(store.effectiveAccessLevel(doc, dept, person), 3);
    }
  }
});

test("permission summary selects the effective deadline and respects a permanent grant", () => {
  const { store } = createStore();
  const dept = "动力研究院";
  const person = "power-1";
  const doc = store.loadDocs().find((item) => item.accessMode === "limited" && item.ownerDept !== dept);
  const soon = new Date(Date.now() + 86400000).toISOString();
  const later = new Date(Date.now() + 2 * 86400000).toISOString();
  store.setGrantMode([doc.id], "dept", dept, "public", 4, soon);
  store.setGrantMode([doc.id], "person", person, "public", 4, later);
  assert.equal(store.permissionSummary(doc, dept, person).grant.source, "person");
  assert.equal(store.permissionSummary(doc, dept, person).grant.expiresAt, later);

  store.setGrantMode([doc.id], "dept", dept, "public", 4);
  const permanent = store.permissionSummary(doc, dept, person);
  assert.equal(permanent.grant.source, "dept");
  assert.equal(permanent.grant.expiresAt, null);

  store.clearPermissions([doc.id], "person", person);
  assert.equal(store.permissionSummary(doc, dept, person).level, 4);
});

test("legacy search-only grants become searchable and visible without enabling online reading", () => {
  const { store, storage } = createStore();
  const dept = "动力研究院";
  const person = "power-1";
  const doc = store.loadDocs().find((item) => item.accessMode === "limited" && item.ownerDept !== dept);
  store.setGrantMode([doc.id], "dept", dept, "limited", 1);
  assert.equal(store.getDoc(doc.id).permissions[dept], 2);
  assert.equal(store.isTrialAccess(doc, dept), false);
  assert.equal(store.documentRights(doc, dept, person).read, null);

  const saved = JSON.parse(storage.get("baige.library.docs.v4"));
  saved.find((item) => item.id === doc.id).permissions[dept] = 1;
  storage.set("baige.library.docs.v4", JSON.stringify(saved));
  const reloadedStore = createStore(storage).store;
  assert.equal(reloadedStore.effectiveAccessLevel(reloadedStore.getDoc(doc.id), dept, person), 2);
  assert.equal(reloadedStore.isTrialAccess(reloadedStore.getDoc(doc.id), dept, person), false);
});

test("library store merges home, permission and file seed data", () => {
  const { store } = createStore();
  const docs = Array.from(store.loadDocs());
  assert.equal(docs.length, 67);
  assert.equal(store.departments.length, 6);
  assert.equal(store.people.length, 19);
  assert.equal(store.peopleForDept("经济研究中心").length, 3);
  assert.equal(store.categories.length, 8);
  assert.equal(new Set(docs.map((doc) => doc.title)).size, 67);
  assert.deepEqual(
    docs.reduce((counts, doc) => {
      counts[doc.origin] = (counts[doc.origin] || 0) + 1;
      return counts;
    }, {}),
    { library: 24, permission: 40, file: 3 },
  );
  const limited = docs.filter((doc) => doc.accessMode === "limited");
  assert.equal(limited.length, 10);
  for (const doc of docs) {
    assert.ok(store.departments.includes(doc.ownerDept));
    assert.ok(["public", "limited"].includes(doc.accessMode));
    assert.ok(doc.title && doc.category && doc.fileType);
    assert.equal(doc.permissions[doc.ownerDept], 4);
    for (const dept of store.departments) {
      if (dept !== doc.ownerDept) assert.equal(doc.permissions[dept], 3);
    }
  }
});

test("four library managers own document categories by responsibility", () => {
  const { store } = createStore();
  assert.deepEqual(Array.from(store.managers.map((manager) => manager.label)), ["经研中心", "标准中心", "知产中心", "数智中心"]);
  assert.deepEqual(Array.from(store.managers.map((manager) => manager.dept)), ["经济研究中心", "船级社规范所", "技术经济中心", "情报研究所"]);
  assert.deepEqual(Array.from(store.managerTypes("经济研究中心")), ["智库成果", "三方研报"]);
  assert.deepEqual(Array.from(store.managerTypes("船级社规范所")), ["船舶标准"]);
  assert.deepEqual(Array.from(store.managerTypes("技术经济中心")), ["行业专利"]);
  assert.deepEqual(Array.from(store.managerTypes("情报研究所")), ["规则规范", "专业书籍", "期刊论文", "其他"]);
  assert.equal(store.managerForCategory("船舶标准").dept, "船级社规范所");
  assert.equal(store.managerForCategory("其他").dept, "情报研究所");
  assert.equal(store.managerLabel("技术经济中心"), "知产中心");

  const counts = {};
  for (const manager of store.managers) counts[manager.dept] = store.uploadsForDept(manager.dept).length;
  assert.deepEqual(counts, { "经济研究中心": 4, "船级社规范所": 2, "技术经济中心": 1, "情报研究所": 8 });

  const managedCounts = {};
  for (const manager of store.managers) managedCounts[manager.dept] = store.managedDocs(manager.dept).length;
  assert.deepEqual(managedCounts, { "经济研究中心": 19, "船级社规范所": 9, "技术经济中心": 9, "情报研究所": 30 });
  for (const manager of store.managers) {
    const types = store.managerTypes(manager.dept);
    const docs = Array.from(store.managedDocs(manager.dept));
    assert.ok(docs.some((doc) => doc.source === "upload"));
    assert.ok(docs.some((doc) => doc.source === "crawl"));
    assert.ok(docs.every((doc) => doc.ownerDept === manager.dept && types.includes(doc.category)));
  }
  assert.deepEqual(Array.from(store.managedDocs("动力研究院")), []);
  for (const doc of store.loadDocs()) {
    assert.equal(doc.ownerDept, store.managerForCategory(doc.category).dept);
  }

  assert.equal(store.getManageDept(), "经济研究中心");
  store.setManageDept("船级社规范所");
  assert.equal(store.getManageDept(), "船级社规范所");
  store.setManageDept("动力研究院");
  assert.equal(store.getManageDept(), "船级社规范所", "non-manager departments are not selectable");
});

test("department management scope only includes uploads owned by that department", () => {
  const { store } = createStore();
  const dept = "经济研究中心";
  const docs = Array.from(store.uploadsForDept(dept));
  assert.ok(docs.length > 0);
  for (const doc of docs) {
    assert.equal(doc.source, "upload");
    assert.equal(doc.ownerDept, dept);
    assert.equal(store.canManageDoc(doc.id, dept), true);
  }
  const crawl = Array.from(store.loadDocs()).find((doc) => doc.source === "crawl" && doc.ownerDept === dept);
  assert.ok(crawl, "the same department can still own crawled documents");
  assert.equal(store.canManageDoc(crawl.id, dept), false);

  const foreign = Array.from(store.loadDocs()).find((doc) => doc.source === "upload" && doc.ownerDept !== dept);
  assert.ok(foreign);
  assert.equal(store.canManageDoc(foreign.id, dept), false);
  assert.deepEqual(Array.from(store.uploadsForDept("不存在的部门")), []);

  store.setCurrentDept("动力研究院");
  assert.equal(store.getCurrentDept(), "动力研究院");
  assert.deepEqual(Array.from(store.uploadsForDept(store.getCurrentDept())), []);
  store.setCurrentDept(dept);
  assert.equal(store.getCurrentDept(), dept);
});

test("library store mutations are shared by permission, file and home views", () => {
  const { store } = createStore();
  const before = store.loadDocs().length;
  const created = store.addDocs([{
    title: "联动测试文档.pdf",
    category: "其他",
    source: "upload",
    fileType: "pdf",
    docType: "文件",
    abstract: "测试上传文档",
  }]);
  assert.equal(store.loadDocs().length, before + 1);
  assert.equal(created[0].permissions[created[0].ownerDept], 4);
  assert.equal(created[0].permissions["动力研究院"], 3);

  store.setPermissions([created[0].id], "动力研究院", 4, "2020-01-01T00:00:00.000Z");
  assert.equal(store.getDoc(created[0].id).permissions["动力研究院"], 4);
  assert.equal(store.effectiveLevel(store.getDoc(created[0].id), "动力研究院"), 3);
  assert.equal(store.purgeExpired(), 1);
  assert.equal(store.effectiveLevel(store.getDoc(created[0].id), "动力研究院"), 3);

  store.setPermissions([created[0].id], "动力研究院", 3);
  assert.equal(store.effectiveLevel(store.getDoc(created[0].id), "动力研究院"), 3);

  store.updateDoc(created[0].id, { secretStatus: "hit", parseStatus: "unparsed" });
  assert.equal(store.getDoc(created[0].id).secretStatus, "hit");

  store.setPersonPermissions([created[0].id], "power-1", 4);
  assert.equal(store.effectivePersonLevel(store.getDoc(created[0].id), "power-1"), 4);
  assert.equal(store.effectiveAccessLevel(store.getDoc(created[0].id), "动力研究院", "power-1"), 4);
  store.setPersonPermissions([created[0].id], "power-1", 4, "2020-01-01T00:00:00.000Z");
  assert.equal(store.effectivePersonLevel(store.getDoc(created[0].id), "power-1"), 0);
  assert.equal(store.purgeExpired(), 1);
  assert.equal(store.effectiveAccessLevel(store.getDoc(created[0].id), "动力研究院", "power-1"), 3);

  assert.equal(store.removeDocs([created[0].id]), 1);
  assert.equal(store.getDoc(created[0].id), null);

  store.removeDocs(store.loadDocs().map((doc) => doc.id));
  assert.equal(store.loadDocs().length, 0);
  assert.equal(store.loadDocs().length, 0, "an explicitly emptied store must not reseed");
});

test("personal permissions cannot reduce the department baseline", () => {
  const { store } = createStore();
  const [doc] = store.addDocs([{
    title: "加授测试.pdf",
    category: "其他",
    source: "upload",
    fileType: "pdf",
    docType: "文件",
    abstract: "测试个人加授",
  }]);
  store.setPermissions([doc.id], "动力研究院", 3);
  assert.throws(
    () => store.setPersonPermissions([doc.id], "power-1", 2),
    /个人授权不能低于部门基础权限/,
  );
  assert.equal(store.effectiveLevel(store.getDoc(doc.id), "动力研究院"), 3);
  assert.equal(store.effectivePersonLevel(store.getDoc(doc.id), "power-1"), 0);
  assert.equal(store.effectiveAccessLevel(store.getDoc(doc.id), "动力研究院", "power-1"), 3);

  store.setPersonPermissions([doc.id], "power-1", 0);
  assert.equal(store.effectiveAccessLevel(store.getDoc(doc.id), "动力研究院", "power-1"), 3);

  store.setPermissions([doc.id], "动力研究院", 0);
  assert.equal(store.effectiveAccessLevel(store.getDoc(doc.id), "动力研究院", "power-1"), 0);

  store.setPermissions([doc.id], "动力研究院", 1);
  store.setPersonPermissions([doc.id], "power-1", 4);
  assert.equal(store.effectiveAccessLevel(store.getDoc(doc.id), "动力研究院", "power-1"), 4);
});

test("limited publication uses target-level public grants for full text and download", () => {
  const { store } = createStore();
  const doc = store.loadDocs().find((item) => item.accessMode === "limited");
  assert.ok(doc);
  const future = new Date(Date.now() + 86400000).toISOString();
  assert.equal(store.effectiveLevel(doc, "动力研究院"), 3);
  assert.equal(store.isTrialAccess(doc, "动力研究院"), true);

  store.setGrantMode([doc.id], "dept", "动力研究院", "public", 4, future);
  let updated = store.getDoc(doc.id);
  assert.equal(updated.permissions["动力研究院"], 4);
  assert.equal(store.isDeptPublicGrant(updated, "动力研究院"), true);
  assert.equal(store.effectiveLevel(updated, "动力研究院"), 4);
  assert.equal(store.isTrialAccess(updated, "动力研究院"), false);
  assert.equal(store.effectiveLevel(updated, "技术经济中心"), 3);

  store.setGrantMode([doc.id], "person", "power-1", "public", 4, future);
  updated = store.getDoc(doc.id);
  assert.equal(store.isPersonPublicGrant(updated, "power-1"), true);
  assert.equal(store.effectivePersonLevel(updated, "power-1"), 4);
  assert.equal(store.effectiveAccessLevel(updated, "动力研究院", "power-1"), 4);
  assert.equal(store.isTrialAccess(updated, "动力研究院", "power-1"), false);

  store.setGrantMode([doc.id], "person", "power-1", "limited", 0, null);
  updated = store.getDoc(doc.id);
  assert.equal(store.isPersonPublicGrant(updated, "power-1"), false);
  assert.equal(store.effectivePersonLevel(updated, "power-1"), 0);

  updated.permissionExpiry["动力研究院"] = new Date(Date.now() - 1000).toISOString();
  assert.equal(store.isDeptPublicGrant(updated, "动力研究院"), false);
  store.purgeExpired();
  assert.equal(store.effectiveLevel(store.getDoc(doc.id), "动力研究院"), 3);
  assert.equal(store.getDoc(doc.id).permissions["动力研究院"], undefined);
  assert.equal(store.getDoc(doc.id).publicDept["动力研究院"], undefined);
});

test("all-public documents use combined discovery and never use target public mode", () => {
  const { store } = createStore();
  const doc = store.loadDocs().find((item) => item.accessMode === "public");
  assert.ok(doc);
  assert.equal(store.effectiveLevel(doc, "动力研究院"), 3);
  assert.equal(store.isTrialAccess(doc, "动力研究院"), false);

  store.setPermissions([doc.id], "动力研究院", 1);
  let updated = store.getDoc(doc.id);
  assert.equal(store.effectiveLevel(updated, "动力研究院"), 2);
  store.setPermissions([doc.id], "动力研究院", 4);
  updated = store.getDoc(doc.id);
  assert.equal(store.effectiveLevel(updated, "动力研究院"), 4);
  assert.equal(store.isDeptPublicGrant(updated, "动力研究院"), false);

  store.setGrantMode([doc.id], "dept", "动力研究院", "public", 4, null);
  updated = store.getDoc(doc.id);
  assert.equal(store.effectiveLevel(updated, "动力研究院"), 4);
  assert.equal(store.isDeptPublicGrant(updated, "动力研究院"), false);
});

test("limited publication numeric grants cannot use level 4", () => {
  const { store } = createStore();
  const doc = store.loadDocs().find((item) => item.accessMode === "limited");
  assert.ok(doc);
  store.setPermissions([doc.id], "动力研究院", 4);
  assert.equal(store.effectiveLevel(store.getDoc(doc.id), "动力研究院"), 3);
  assert.throws(
    () => store.setPersonPermissions([doc.id], "power-1", 4),
    /有限公开文档的个人下载只能通过全部公开/,
  );
});

test("restore clears overrides and returns to document defaults", () => {
  const { store } = createStore();
  const doc = store.loadDocs().find((item) => item.accessMode === "limited");
  assert.ok(doc);
  const future = new Date(Date.now() + 86400000).toISOString();
  store.setGrantMode([doc.id], "dept", "动力研究院", "public", 4, future);
  assert.equal(store.effectiveLevel(store.getDoc(doc.id), "动力研究院"), 4);
  assert.equal(store.clearPermissions([doc.id], "dept", "动力研究院"), 1);
  assert.equal(store.effectiveLevel(store.getDoc(doc.id), "动力研究院"), 3);
  assert.equal(store.getDoc(doc.id).permissionExpiry["动力研究院"], undefined);
  assert.equal(store.getDoc(doc.id).publicDept["动力研究院"], undefined);
});

test("legacy v3 documents migrate without losing uploads and public grants", () => {
  const { store, storage } = createStore();
  const legacy = [{
    id: 1,
    title: "旧版权限文档.pdf",
    category: "智库成果",
    source: "upload",
    ownerDept: "经济研究中心",
    accessMode: "limited",
    permissions: { "经济研究中心": 3, "动力研究院": 0, "技术经济中心": 0 },
    permissionExpiry: { "动力研究院": "2026-12-31T15:59:59.000Z" },
    publicDept: { "动力研究院": true },
    personPermissions: {},
    personPermissionExpiry: {},
    publicPerson: {},
  }];
  storage.set("baige.library.docs.v3", JSON.stringify(legacy));
  const [doc] = store.loadDocs();
  assert.equal(doc.title, "旧版权限文档.pdf");
  assert.equal(doc.permissions[doc.ownerDept], 4);
  assert.equal(doc.permissions["动力研究院"], 4);
  assert.equal(doc.permissions["技术经济中心"], 3);
  assert.equal(store.isDeptPublicGrant(doc, "动力研究院"), true);
  assert.ok(storage.has("baige.library.docs.v4"));
});
