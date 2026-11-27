const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

function setup() {
  const data = new Map();
  const session = new Map();
  const storage = (map) => ({
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  });
  const window = {
    crypto: webcrypto,
    navigator: { onLine: true },
    localStorage: storage(data),
    sessionStorage: storage(session),
    addEventListener() {},
  };
  const scope = vm.createContext({ window, TextEncoder, Uint8Array });
  for (const file of ["iam-store.js", "registration-store.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), scope);
  }
  return { reg: window.BaigeRegistration, iam: window.BaigeIamStore, window, data, scope };
}

const form = {
  email: "External@EXAMPLE.test", password: "Secret8*Demo", phone: "18800007007",
  organizationName: "示例船舶企业", departmentName: "研发部",
};

test("opening an application requires the selected department to belong to its enterprise", async () => {
  const { reg, iam, data } = setup();
  const application = await reg.submit(form);
  assert.equal(application.status, "pending");
  assert.equal(iam.users().some(user => user.email === "external@example.test"), false);
  await assert.rejects(reg.login({ mode: "email", ...form }), /待审核/);
  await assert.rejects(reg.login({ mode: "phone", phone: form.phone }), /待审核/);
  await assert.rejects(reg.submit({ ...form, email: "another@example.test" }), /待审核/);
  assert.equal(data.get(iam.KEY).includes(form.password), false);
  assert.equal(Object.hasOwn(reg.list()[0], "credential"), false);

  const org = await reg.addOrganization(form.organizationName);
  const otherOrg = await reg.addOrganization("另一家企业");
  const otherDept = await reg.addDepartment(otherOrg.id, form.departmentName);
  const correctDept = await reg.addDepartment(org.id, form.departmentName);
  await assert.rejects(reg.approve(application.id, {
    nickname: "外网用户", organizationId: org.id, departmentId: otherDept.id,
  }), /组织不存在|部门不属于/);
  assert.equal(reg.list()[0].status, "pending");
  await Promise.all(Array.from({ length: 2 }, () => reg.approve(application.id, {
    nickname: "外网用户", organizationId: org.id, departmentId: correctDept.id,
  })));

  const users = iam.users().filter(user => user.registrationId === application.id);
  assert.equal(users.length, 1);
  assert.equal(users[0].nickname, "外网用户");
  assert.equal(users[0].departmentId, correctDept.id);
  assert.equal(users[0].organizationId, org.id);
  assert.equal(users[0].department, "示例船舶企业 / 研发部");
  assert.deepEqual(Array.from(users[0].roleIds), [iam.EXTERNAL_DEFAULT_ROLE_ID]);
  assert.equal(iam.requests().length, 0);
  await assert.rejects(reg.login({ mode: "email", ...form, password: "wrong" }), /密码/);
  assert.equal((await reg.login({ mode: "email", ...form })).userId, users[0].id);
  assert.equal((await reg.login({ mode: "phone", phone: form.phone })).userId, users[0].id);
  assert.equal(reg.list()[0].smsStatus, "sent");
  assert.equal(reg.list()[0].smsAttempts, 1);
});

test("opening without a custom nickname uses the entire registration email", async () => {
  const { reg, iam } = setup();
  const email = "department-registration.contact-team@example.test";
  const application = await reg.submit({ ...form, email });
  const org = await reg.addOrganization(form.organizationName);
  const dept = await reg.addDepartment(org.id, form.departmentName);
  const opened = await reg.approve(application.id, { organizationId: org.id, departmentId: dept.id });
  assert.equal(opened.nickname, email);
  assert.equal(iam.users().find(user => user.id === opened.userId).nickname, email);
});

test("closing incorrect material permits resubmission and does not open an account", async () => {
  const { reg, iam } = setup();
  const first = await reg.submit(form);
  iam.setActor("iam-reviewer");
  await assert.rejects(reg.reject(first.id, "企业资料需核实"), /管理员/);
  iam.setActor("iam-admin");
  await reg.reject(first.id, "邮件已告知需补齐部门资料");
  await assert.rejects(reg.login({ mode: "email", ...form }), /重新提交/);
  const second = await reg.submit(form);
  assert.notEqual(first.id, second.id);
  assert.equal(iam.users().some(user => user.registrationId), false);
  assert.equal(reg.list().find(row => row.id === first.id).status, "rejected");
  assert.equal(reg.list().find(row => row.id === second.id).status, "pending");
});

test("SMS failure preserves the opened account and the same notification can be retried", async () => {
  const { reg, iam, window } = setup();
  const org = await reg.addOrganization(form.organizationName);
  const dept = await reg.addDepartment(org.id, form.departmentName);
  const application = await reg.submit(form);
  window.navigator.onLine = false;
  const approved = await reg.approve(application.id, {
    nickname: "外网用户", organizationId: org.id, departmentId: dept.id,
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.smsStatus, "failed");
  assert.equal((await reg.login({ mode: "email", ...form })).userId, approved.userId);
  window.navigator.onLine = true;
  await reg.retrySms(application.id);
  assert.equal(reg.list()[0].smsStatus, "sent");
  assert.equal(reg.list()[0].smsAttempts, 2);
  assert.equal(iam.users().filter(user => user.registrationId === application.id).length, 1);
});

test("department grants keep registered users in different enterprises isolated", async () => {
  const { reg, window, scope } = setup();
  const opened = [];
  for (const [organizationName, phone, email] of [
    [form.organizationName, form.phone, form.email],
    ["另一家企业", "18800007008", "another@example.test"],
  ]) {
    const org = await reg.addOrganization(organizationName);
    const dept = await reg.addDepartment(org.id, form.departmentName);
    const application = await reg.submit({ ...form, organizationName, phone, email });
    const record = await reg.approve(application.id, {
      nickname: "验收人员", organizationId: org.id, departmentId: dept.id,
    });
    opened.push({ userId: record.userId, dept: `${org.name} / ${dept.name}` });
  }
  for (const file of ["library-data.js", "library-store.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), scope);
  }
  const library = window.BaigeLibraryStore;
  const doc = library.loadDocs().find(item => item.accessMode === "limited");
  assert.ok(doc);
  library.setGrantMode([doc.id], "dept", opened[0].dept, "public", 4);
  assert.equal(library.documentRights(doc, opened[0].dept, opened[0].userId).download.source, "dept");
  assert.equal(library.documentRights(doc, opened[1].dept, opened[1].userId).download, null);
});
