(() => {
  "use strict";

  const iam = window.BaigeIamStore;
  const emailFormat = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
  const phoneFormat = /^1[3-9]\d{9}$/;
  const text = (value) => typeof value === "string" ? value.trim() : "";
  const canonical = (value) => text(value).normalize("NFKC").toLowerCase();
  const timestamp = () => new Date().toISOString();
  const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const identifier = (prefix) => `${prefix}-${hex(window.crypto.getRandomValues(new Uint8Array(12)))}`;
  const view = ({ credential, ...record }) => record;

  function requireAdmin() {
    const admin = iam.actor();
    if (admin.kind !== "admin") throw new Error("仅管理员可以处理外网注册申请。");
    return admin;
  }

  function nameOf(value, label, maximum) {
    const name = text(value);
    if (name.length < 2 || name.length > maximum) throw new Error(`${label}需填写 2–${maximum} 个字。`);
    return name;
  }

  async function passwordDigest(password, salt) {
    const crypto = window.crypto?.subtle;
    if (!crypto) throw new Error("当前浏览器无法保存登录凭据，请通过本机预览地址打开。");
    const encoding = new TextEncoder();
    const key = await crypto.importKey("raw", encoding.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bytes = await crypto.deriveBits({
      name: "PBKDF2", hash: "SHA-256", salt: encoding.encode(salt), iterations: 100000,
    }, key, 256);
    return hex(new Uint8Array(bytes));
  }

  function activeDefault(roles) {
    const role = roles.find((item) => item.id === iam.EXTERNAL_DEFAULT_ROLE_ID);
    if (!role || role.status !== "normal" || role.menuPermissions?.some(iam.isPrivilegedMenu)) return null;
    return role;
  }

  function defaultRole() {
    requireAdmin();
    return activeDefault(iam.roles());
  }

  function list() {
    requireAdmin();
    return iam.registrationRead().applications.map(view);
  }

  function organizations() {
    requireAdmin();
    return iam.registrationRead().organizations;
  }

  function findApplication(value, id) {
    const application = value.registration.applications.find((row) => row.id === id);
    if (!application) throw new Error("这条注册申请不存在。");
    return application;
  }

  function contactTaken(users, email, phone) {
    return users.some((user) => canonical(user.email) === email || canonical(user.username) === email || user.phone === phone);
  }

  async function submit(input) {
    const email = canonical(input.email);
    const phone = text(input.phone);
    const password = typeof input.password === "string" ? input.password : "";
    const organizationName = nameOf(input.organizationName, "企业名称", 40);
    const departmentName = nameOf(input.departmentName, "部门名称", 30);
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9\s]/];
    if (!emailFormat.test(email) || email.length > 254) throw new Error("请输入有效邮箱。");
    if (!phoneFormat.test(phone)) throw new Error("请输入正确的 11 位手机号。");
    if (password.length < 8 || password.length > 20 || classes.filter((pattern) => pattern.test(password)).length < 3) {
      throw new Error("密码需 8–20 位，并包含大小写字母、数字、特殊字符中的至少 3 种。");
    }
    const salt = identifier("credential");
    const digest = await passwordDigest(password, salt);
    return iam.registrationTransaction((value) => {
      const { applications } = value.registration;
      if (contactTaken(value.users, email, phone)) throw new Error("邮箱或手机号已注册，请前往登录。");
      if (applications.some((row) => row.status === "pending" && (row.email === email || row.phone === phone))) {
        throw new Error("该邮箱或手机号已有待审核的注册申请。");
      }
      const record = {
        id: identifier("registration"), email, phone, organizationName, departmentName,
        credential: { salt, digest }, status: "pending", createdAt: timestamp(),
        smsStatus: null, smsAttempts: 0,
      };
      applications.unshift(record);
      return view(record);
    });
  }

  function addOrganization(input) {
    const name = nameOf(input, "企业名称", 40);
    return iam.registrationTransaction((value) => {
      requireAdmin();
      const entries = value.registration.organizations;
      if (entries.some((org) => canonical(org.name) === canonical(name))) throw new Error("该企业已存在，请选择已有企业。");
      const organization = { id: identifier("organization"), name, departments: [] };
      entries.push(organization);
      return organization;
    });
  }

  function addDepartment(organizationId, input) {
    const name = nameOf(input, "部门名称", 30);
    return iam.registrationTransaction((value) => {
      requireAdmin();
      const organization = value.registration.organizations.find((item) => item.id === organizationId);
      if (!organization) throw new Error("该企业不存在，请先添加企业。");
      if (organization.departments.some((item) => canonical(item.name) === canonical(name))) throw new Error("该企业下已存在同名部门。");
      const qualified = canonical(`${organization.name} / ${name}`);
      if (value.registration.organizations.some((org) => org.departments.some((dept) =>
        canonical(`${org.name} / ${dept.name}`) === qualified))) {
        throw new Error("该企业与部门组合已被使用，请核对组织名称。");
      }
      const department = { id: identifier("department"), name };
      organization.departments.push(department);
      return department;
    });
  }

  function updateSms(id, retry = false) {
    return iam.registrationTransaction((value) => {
      requireAdmin();
      const record = findApplication(value, id);
      if (record.status !== "approved") throw new Error("账号开通后才可发送通知。");
      if (!record.smsStatus || record.smsStatus === "queued" || (retry && record.smsStatus === "failed")) {
        record.smsStatus = window.navigator?.onLine === false ? "failed" : "sent";
        record.smsAttempts += 1;
        record.smsUpdatedAt = timestamp();
      }
      return view(record);
    });
  }

  async function approve(id, input) {
    const result = await iam.registrationTransaction((value) => {
      const admin = requireAdmin();
      const record = findApplication(value, id);
      if (record.status === "approved") return view(record);
      if (record.status !== "pending") throw new Error("这条申请已结束，请处理重新提交的申请。");
      const organization = value.registration.organizations.find((item) => item.id === input.organizationId);
      const department = organization?.departments.find((item) => item.id === input.departmentId);
      if (!department) throw new Error("该组织不存在或部门不属于所选企业，请先添加组织，再确认开通。");
      const nickname = text(input.nickname) || record.email;
      if (nickname !== record.email && nickname.length > 40) throw new Error("自定义昵称最多 40 个字。");
      const role = activeDefault(value.roles);
      if (!role || iam.pendingRoleChange(role.id)) throw new Error("外网默认角色暂不可用，请处理相关角色后再开通。");
      if (contactTaken(value.users, record.email, record.phone)) throw new Error("邮箱或手机号已被账号使用，请核对申请。");
      const user = {
        id: identifier("external-user"), registrationId: record.id, username: record.email, email: record.email,
        nickname, phone: record.phone, status: "normal", createdAt: timestamp(), roleIds: [role.id],
        organizationId: organization.id, departmentId: department.id, department: `${organization.name} / ${department.name}`,
      };
      value.users.unshift(user);
      role.userIds = [...new Set([...(role.userIds || []), user.id])];
      Object.assign(record, {
        status: "approved", reviewedAt: timestamp(), reviewedBy: admin.name, userId: user.id,
        nickname, organizationId: organization.id, departmentId: department.id, smsStatus: "queued",
      });
      value.events.push({
        id: identifier("registration-event"), type: "external-registration-opened", createdAt: record.reviewedAt,
        actor: { id: admin.id, name: admin.name }, userId: user.id, registrationId: record.id, roleId: role.id,
      });
      return view(record);
    });
    if (result.smsStatus !== "queued") return result;
    // Account creation is already saved. A notification write can be retried separately.
    return updateSms(id).catch(() => result);
  }

  function reject(id, reason) {
    return iam.registrationTransaction((value) => {
      const admin = requireAdmin();
      const record = findApplication(value, id);
      if (record.status !== "pending") throw new Error("这条申请已处理。");
      const detail = text(reason);
      if (!detail || detail.length > 400) throw new Error("请记录资料有误的原因，最多 400 个字。");
      Object.assign(record, { status: "rejected", reason: detail, reviewedAt: timestamp(), reviewedBy: admin.name });
      return view(record);
    });
  }

  async function login(input) {
    const phoneMode = input.mode === "phone";
    const contact = phoneMode ? text(input.phone) : canonical(input.email);
    const records = iam.registrationRead().applications;
    const record = records.find((row) => (phoneMode ? row.phone : row.email) === contact);
    if (!record) return null;
    if (!phoneMode) {
      const password = typeof input.password === "string" ? input.password : "";
      if (!password || password.length > 20 ||
          await passwordDigest(password, record.credential.salt) !== record.credential.digest) {
        throw new Error("邮箱或密码不正确。");
      }
    }
    if (record.status === "pending") throw new Error("注册申请待审核，开通后将短信通知你。");
    if (record.status === "rejected") throw new Error("注册资料需要核对，请查看邮件并重新提交申请。");
    const user = iam.users().find((item) => item.id === record.userId);
    if (user?.status !== "normal" || (phoneMode ? user.phone !== record.phone : canonical(user.email || user.username) !== record.email)) {
      throw new Error("当前账号不可登录，请联系管理员。");
    }
    return { userId: user.id };
  }

  window.BaigeRegistration = Object.freeze({
    submit, login, list, organizations, defaultRole, addOrganization, addDepartment, approve, reject,
    retrySms: (id) => updateSms(id, true), subscribe: iam.subscribe,
  });
})();
