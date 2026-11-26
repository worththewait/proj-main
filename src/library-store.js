(() => {
  "use strict";

  const DOC_KEY = "baige.library.docs.v4";
  const LEGACY_DOC_KEY = "baige.library.docs.v3";
  const DEPT_KEY = "baige.library.dept.v1";
  const MANAGE_KEY = "baige.library.manage-dept.v1";
  const USER_KEY = "baige.library.user.v1";
  const DEFAULT_READER = Object.freeze({ id: "platform-default", name: "系统管理员", dept: "中船综合院" });
  const DEPARTMENTS = ["经济研究中心", "动力研究院", "技术经济中心", "船级社规范所", "国际航运研究中心", "情报研究所"];
  // Four departments run 百舸文库; the other organization departments stay as authorization targets.
  const LIBRARY_MANAGERS = [
    { label: "经研中心", dept: "经济研究中心", types: ["智库成果", "三方研报"] },
    { label: "标准中心", dept: "船级社规范所", types: ["船舶标准"] },
    { label: "知产中心", dept: "技术经济中心", types: ["行业专利"] },
    { label: "数智中心", dept: "情报研究所", types: ["规则规范", "专业书籍", "期刊论文", "其他"] },
  ];
  const PEOPLE = [
    { id: "eco-1", name: "张海宁", dept: "经济研究中心" },
    { id: "eco-2", name: "李明远", dept: "经济研究中心" },
    { id: "eco-3", name: "王振国", dept: "经济研究中心" },
    { id: "power-1", name: "陈晓峰", dept: "动力研究院" },
    { id: "power-2", name: "刘洋", dept: "动力研究院" },
    { id: "power-3", name: "周慕云", dept: "动力研究院" },
    { id: "tech-1", name: "赵启明", dept: "技术经济中心" },
    { id: "tech-2", name: "孙倩", dept: "技术经济中心" },
    { id: "tech-3", name: "郑海", dept: "技术经济中心" },
    { id: "class-1", name: "徐立", dept: "船级社规范所" },
    { id: "class-2", name: "高远", dept: "船级社规范所" },
    { id: "class-3", name: "韩雪", dept: "船级社规范所" },
    { id: "intl-1", name: "E. Roberts", dept: "国际航运研究中心" },
    { id: "intl-2", name: "林嘉", dept: "国际航运研究中心" },
    { id: "intl-3", name: "宋宁", dept: "国际航运研究中心" },
    { id: "intel-1", name: "罗文", dept: "情报研究所" },
    { id: "intel-2", name: "蒋欣", dept: "情报研究所" },
    { id: "intel-3", name: "何静", dept: "情报研究所" },
  ];
  const FALLBACK_CATEGORIES = ["智库成果", "船舶标准", "行业专利", "三方研报", "规则规范", "专业书籍", "期刊论文", "其他"];
  const CATEGORIES = (window.BaigeLibraryData?.categories || []).map((item) => item.name);
  const TYPES = CATEGORIES.length ? CATEGORIES : FALLBACK_CATEGORIES;
  /* 分类可在「分类归属」里新增，写作 TYPES 之外的后备分类。 */
  function allTypes() {
    const store = window.BaigeLibraryCategoryStore;
    const list = store ? (store.types ? store.types() : store.categories?.()) : null;
    return Array.isArray(list) && list.length ? list.slice() : TYPES.slice();
  }
  const PERMISSION_TITLES = [
    "2026年全球造船业市场展望", "IMO 2050碳减排目标评估", "液化天然气动力船舶推进技术",
    "船舶绿色化转型路径研究", "智能船舶系统集成测试规范", "海事数字化转型案例集",
    "船舶金融市场动态研究", "全球海运格局影响分析", "船用低速机排放测试规范",
    "绿色甲醇燃料供应体系", "船舶配套产业链调研报告", "人工智能辅助设计风险工具",
  ];
  const ORGS = ["中船集团经济研究中心", "中船动力研究院", "中国船级社", "艾瑞咨询", "国际海事研究机构", "中船重工技术经济中心"];
  const AUTHORS = ["张海宁", "李明远", "王振国", "陈晓峰", "刘洋", "E. Roberts", "课题组", "周慕云"];

  let cache = null;
  let accountReaders = null;
  window.BaigeIamStore?.subscribe?.(() => { accountReaders = null; });

  function approvedReaders() {
    if (!accountReaders) {
      accountReaders = (window.BaigeIamStore?.users() || [])
        .filter((user) => user.status === "normal")
        .map((user) => ({ id: user.id, name: user.nickname || user.username, dept: user.department || "" }));
    }
    return accountReaders;
  }

  function readerForAccount(accountId) {
    const reader = accountId == null ? DEFAULT_READER : approvedReaders().find((person) => person.id === accountId);
    return reader ? { ...reader } : null;
  }

  function grantPeople() {
    return [...PEOPLE, DEFAULT_READER, ...approvedReaders()];
  }

  function authorizationDepartments() {
    return [...new Set([...DEPARTMENTS, DEFAULT_READER.dept, ...approvedReaders().map((person) => person.dept).filter(Boolean)])];
  }

  // 分类归属调整后，文档的负责部门随之变化，缓存需要重新载入。
  window.addEventListener("baige:library-category", () => { cache = null; });
  // 其他标签页改了归属时，旧页面再次提交也要按最新分工判断。
  window.addEventListener("storage", (event) => {
    const key = window.BaigeLibraryCategoryStore?.KEY;
    if (event.key === DOC_KEY || (key && event.key === key)) cache = null;
  });

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); } catch { /* file:// or private mode */ }
  }
  function blankPermissions(ownerDept) {
    return Object.fromEntries(DEPARTMENTS.map((dept) => [dept, dept === ownerDept ? 4 : 3]));
  }
  function limitedPermissions(ownerDept) {
    return blankPermissions(ownerDept);
  }
  function normalizePermissions(value, ownerDept, accessMode) {
    const permissions = { ...blankPermissions(ownerDept), ...normalizePermissionMap(value) };
    // The owner department always keeps the full permission set.
    if (ownerDept) permissions[ownerDept] = 4;
    // Limited-public documents can only reach download through the target-level public grant.
    if (accessMode === "limited") return permissions;
    return permissions;
  }
  function normalizeExpiry(value) {
    const names = new Set([...DEPARTMENTS, ...Object.keys(value || {})]);
    return Object.fromEntries([...names].map((dept) => [dept, value?.[dept] ? String(value[dept]) : null]));
  }
  function normalizePersonMap(value) {
    return value && typeof value === "object" ? { ...value } : {};
  }

  function permissionLevel(value) {
    const level = Math.max(0, Math.min(4, Math.trunc(Number(value) || 0)));
    return level === 1 ? 2 : level;
  }

  function normalizePermissionMap(value) {
    return Object.fromEntries(Object.entries(normalizePersonMap(value)).map(([id, level]) => [id, permissionLevel(level)]));
  }

  function hasExpired(expiresAt, now) {
    return Boolean(expiresAt && Date.parse(expiresAt) <= now);
  }
  /* 归属部门以「分类归属」配置为准，未加载配置时回落到内置分工。 */
  function ownerFor(category) {
    const store = window.BaigeLibraryCategoryStore;
    if (store) return store.ownerFor(category);
    const fallback = LIBRARY_MANAGERS.find((manager) => manager.types.includes(category)) || LIBRARY_MANAGERS[LIBRARY_MANAGERS.length - 1];
    return fallback.dept;
  }
  function managerForCategory(category) {
    const dept = ownerFor(category);
    return { label: managerLabel(dept), dept, types: managerTypes(dept) };
  }
  function managerDepts() {
    const owning = DEPARTMENTS.filter((dept) => managerTypes(dept).length > 0);
    // 已知管理视角保持原有顺序，新接手的部门追加在后。
    const known = LIBRARY_MANAGERS.map((manager) => manager.dept).filter((dept) => owning.includes(dept));
    return [...known, ...owning.filter((dept) => !known.includes(dept))];
  }
  function managerList() {
    return managerDepts().map((dept) => ({ label: managerLabel(dept), dept, types: managerTypes(dept) }));
  }
  function normalizeDoc(doc, id) {
    const category = allTypes().includes(doc.category) ? doc.category : "其他";
    const previousOwner = DEPARTMENTS.includes(doc.ownerDept) ? doc.ownerDept : "";
    // 类型转为「未分配」时，已有文档仍由原部门管理。
    const ownerDept = ownerFor(category) || previousOwner;
    const accessMode = doc.accessMode === "limited" ? "limited" : "public";
    const permissions = doc.permissions
      ? normalizePermissions(doc.permissions, ownerDept, accessMode)
      : accessMode === "limited" ? limitedPermissions(ownerDept) : blankPermissions(ownerDept);
    const permissionExpiry = normalizeExpiry(doc.permissionExpiry);
    const explicitDept = doc.explicitDept && typeof doc.explicitDept === "object" ? { ...doc.explicitDept } : {};
    const publicDeptMap = accessMode === "limited" ? normalizePersonMap(doc.publicDept) : {};
    // 归属变更时只收回「因归属自动获得」的 4 级；显式单独授予的权限保留。
    const autoOwner = DEPARTMENTS.includes(doc.autoOwner) ? doc.autoOwner : previousOwner;
    if (autoOwner && autoOwner !== ownerDept && !explicitDept[autoOwner] && Number(permissions[autoOwner]) === 4) {
      permissions[autoOwner] = 3;
      permissionExpiry[autoOwner] = null;
      delete publicDeptMap[autoOwner];
    }
    if (ownerDept) {
      permissions[ownerDept] = 4;
      permissionExpiry[ownerDept] = null;
    }
    return {
      id,
      title: String(doc.title || "").trim(),
      category,
      source: doc.source === "upload" ? "upload" : "crawl",
      sourceLabel: doc.source === "upload" ? "部门上传" : "爬虫公开",
      ownerDept,
      accessMode,
      org: doc.org || "船舶研究院",
      author: doc.author || "系统管理员",
      date: doc.date || "2026-01-01",
      uploadedAt: doc.uploadedAt || "",
      updatedAt: doc.updatedAt || "",
      docType: doc.docType || "报告",
      fileType: doc.fileType === "pdf" ? "pdf" : "doc",
      version: doc.version || "V1.0.0",
      strategy: doc.strategy || "通用解析策略",
      parseStatus: doc.parseStatus || "parsed",
      secretStatus: doc.secretStatus || "passed",
      kw: Array.isArray(doc.kw) ? doc.kw.map(String) : [],
      auditReason: typeof doc.auditReason === "string" ? doc.auditReason : "",
      hot: Number(doc.hot) || 0,
      abstract: doc.abstract || "",
      origin: doc.origin || "library",
      permissions,
      permissionExpiry,
      autoOwner: ownerDept,
      explicitDept,
      publicDept: publicDeptMap,
      publicPerson: accessMode === "limited" ? normalizePersonMap(doc.publicPerson) : {},
      personPermissions: normalizePermissionMap(doc.personPermissions),
      personPermissionExpiry: normalizePersonMap(doc.personPermissionExpiry),
      grantHistory: Array.isArray(doc.grantHistory) ? doc.grantHistory : [],
    };
  }

  function buildSeed() {
    const docs = [];
    const seen = new Set();
    const add = (doc) => {
      const title = String(doc.title || "").trim();
      const key = title.toLowerCase();
      if (!title || seen.has(key)) return;
      seen.add(key);
      const ownerDept = doc.ownerDept || DEPARTMENTS[docs.length % DEPARTMENTS.length];
      const accessMode = doc.accessMode === "limited" ? "limited" : "public";
      docs.push(normalizeDoc({ ...doc, title, ownerDept, accessMode }, docs.length + 1));
    };

    (window.BaigeLibraryData?.docs || []).forEach((doc) => {
      const title = doc.t;
      add({
        title,
        category: doc.cat,
        source: "crawl",
        sourceLabel: "爬虫公开",
        accessMode: "public",
        org: doc.org,
        author: doc.author,
        date: doc.date,
        docType: doc.type || "报告",
        fileType: /pdf|报告|分析|研究|规范|标准|专利|综述|白皮书|手册|规则|指南/.test(title) ? "pdf" : "doc",
        hot: doc.hot,
        abstract: doc.abstract,
        origin: "library",
      });
    });

    for (let i = 0; i < 40; i += 1) {
      const isCrawl = i % 3 !== 0;
      const repeat = i >= PERMISSION_TITLES.length ? `（第${Math.floor(i / PERMISSION_TITLES.length) + 1}辑）` : "";
      add({
        title: PERMISSION_TITLES[i % PERMISSION_TITLES.length] + repeat,
        category: TYPES[i % TYPES.length],
        source: isCrawl ? "crawl" : "upload",
        sourceLabel: isCrawl ? "爬虫公开" : "部门上传",
        accessMode: i % 4 === 0 ? "limited" : "public",
        org: ORGS[i % ORGS.length],
        author: AUTHORS[i % AUTHORS.length],
        date: `2026-0${(i % 8) + 1}-0${(i % 9) + 1}`,
        docType: isCrawl ? "公开文档" : "部门文档",
        fileType: i % 2 ? "pdf" : "doc",
        hot: 0,
        abstract: `${isCrawl ? "爬虫平台公开" : "部门上传"}文档，主题为${TYPES[i % TYPES.length]}。`,
        origin: "permission",
      });
    }

    [
      { title: "测试文档_A.docx", category: "其他", source: "upload", fileType: "doc", org: "船舶研究院", author: "系统管理员", date: "2026-07-03" },
      { title: "船舶设计规范汇编.pdf", category: "船舶标准", source: "crawl", fileType: "pdf", org: "中国船级社", author: "系统管理员", date: "2026-07-03" },
      { title: "2026全球造船市场动态.pdf", category: "三方研报", source: "crawl", fileType: "pdf", org: "国际海事研究机构", author: "系统管理员", date: "2026-07-03" },
    ].forEach((item) => add({
      ...item,
      sourceLabel: item.source === "upload" ? "部门上传" : "爬虫公开",
      accessMode: "public",
      docType: "文件",
      hot: 0,
      abstract: "文件管理中的演示文档，已纳入统一文库数据。",
      origin: "file",
    }));

    return docs;
  }

  function validateStored(list) {
    return Array.isArray(list) && list.every((doc) => doc && typeof doc.title === "string" && doc.title.trim());
  }

  function effectiveLevel(doc, dept, now = Date.now()) {
    if (!doc || !dept) return 0;
    if (dept === doc.ownerDept) return 4;
    const level = permissionLevel(doc.permissions?.[dept] ?? 3);
    if (level === 0) return 0;
    if (hasExpired(doc.permissionExpiry?.[dept], now)) return 3;
    if (doc.accessMode === "limited" && !doc.publicDept?.[dept]) return Math.min(level, 3);
    return level;
  }

  function effectivePersonLevel(doc, personId, now = Date.now()) {
    if (!doc || !personId) return 0;
    if (hasExpired(doc.personPermissionExpiry?.[personId], now)) return 0;
    const level = permissionLevel(doc.personPermissions?.[personId]);
    if (doc.accessMode === "limited" && !doc.publicPerson?.[personId]) return Math.min(level, 3);
    return level;
  }

  function effectiveAccessLevel(doc, dept, personId, now = Date.now()) {
    return Math.max(effectiveLevel(doc, dept, now), effectivePersonLevel(doc, personId, now));
  }

  function isDeptPublicGrant(doc, dept) {
    return doc?.accessMode === "limited" && Boolean(doc.publicDept?.[dept]) && effectiveLevel(doc, dept) >= 4;
  }

  function isPersonPublicGrant(doc, personId) {
    return doc?.accessMode === "limited" && Boolean(doc.publicPerson?.[personId]) && effectivePersonLevel(doc, personId) >= 4;
  }

  function isTrialAccess(doc, dept, personId = "", now = Date.now()) {
    return doc?.accessMode === "limited" && effectiveAccessLevel(doc, dept, personId, now) === 3;
  }

  function longestGrant(grants) {
    return grants.reduce((best, item) =>
      !best || (best.expiresAt && (!item.expiresAt || Date.parse(item.expiresAt) > Date.parse(best.expiresAt))) ? item : best, null);
  }

  function permissionSummary(doc, dept, personId, now = Date.now()) {
    const deptLevel = effectiveLevel(doc, dept, now);
    const personLevel = effectivePersonLevel(doc, personId, now);
    const level = Math.max(deptLevel, personLevel);
    const grants = [];
    if (deptLevel && deptLevel === level) {
      const owner = dept === doc.ownerDept;
      const expiresAt = owner || deptLevel === 3 ? null : doc.permissionExpiry?.[dept] || null;
      grants.push({ source: owner ? "owner" : "dept", expiresAt });
    }
    if (personLevel && personLevel === level) {
      grants.push({ source: "person", expiresAt: doc.personPermissionExpiry?.[personId] || null });
    }
    return { deptLevel, personLevel, level, grant: longestGrant(grants) };
  }

  function explicitGrant(doc, kind, targetId) {
    if (!targetId || (kind === "dept" && targetId === doc.ownerDept)) return null;
    const person = kind === "person";
    const level = Number((person ? doc.personPermissions : doc.permissions)?.[targetId] || 0);
    const expiresAt = (person ? doc.personPermissionExpiry : doc.permissionExpiry)?.[targetId] || null;
    const full = doc.accessMode === "limited"
      ? level >= 4 && Boolean((person ? doc.publicPerson : doc.publicDept)?.[targetId])
      : level >= 3 && (person || level >= 4 || expiresAt || doc.explicitDept?.[targetId]);
    if (!full) return null;
    return { source: kind, targetId, expiresAt, download: level >= 4 };
  }

  function documentRights(doc, dept, personId, now = Date.now()) {
    if (!doc) return { read: null, download: null, received: false, history: [] };
    const person = peopleForDept(dept).some((item) => item.id === personId) ? personId : "";
    const grants = [explicitGrant(doc, "dept", dept), explicitGrant(doc, "person", person)]
      .filter((grant) => grant && (!grant.expiresAt || Date.parse(grant.expiresAt) > now));
    let read = longestGrant(grants);
    let download = longestGrant(grants.filter((grant) => grant.download));
    if (dept && dept === doc.ownerDept) {
      read = download = { source: "owner", expiresAt: null };
    } else if (doc.accessMode === "public" && effectiveLevel(doc, dept, now) >= 3) {
      read = { source: "public", expiresAt: null };
    }
    const history = (doc.grantHistory || []).filter((record) =>
      record.source === "dept" ? record.targetId === dept : record.targetId === person);
    return { read, download, received: grants.length > 0, history };
  }

  function recordEndedGrant(doc, kind, targetId, nextLevel = 0, nextPublic = false) {
    const grant = explicitGrant(doc, kind, targetId);
    if (!grant) return;
    const now = Date.now();
    const expired = grant.expiresAt && Date.parse(grant.expiresAt) <= now;
    const stillReads = doc.accessMode === "limited" ? nextPublic && nextLevel >= 4 : nextLevel >= 3;
    const read = expired || !stillReads;
    const download = grant.download && (expired || !stillReads || nextLevel < 4);
    if (!read && !download) return;
    doc.grantHistory.unshift({
      ...grant, read: Boolean(read), download: Boolean(download),
      status: expired ? "expired" : "revoked",
      endedAt: expired ? grant.expiresAt : new Date(now).toISOString(),
    });
  }

  function purgeExpired(save = true) {
    if (!cache) return 0;
    let changed = 0;
    const now = Date.now();
    cache.forEach((doc) => {
      Object.keys(doc.permissionExpiry || {}).forEach((dept) => {
        const expiry = doc.permissionExpiry?.[dept];
        if (!expiry || Number(doc.permissions?.[dept] || 0) <= 0) return;
        if (Date.parse(expiry) <= now) {
          recordEndedGrant(doc, "dept", dept);
          delete doc.permissions[dept];
          delete doc.permissionExpiry[dept];
          if (doc.explicitDept) delete doc.explicitDept[dept];
          if (doc.publicDept) delete doc.publicDept[dept];
          changed += 1;
        }
      });
      Object.keys(doc.personPermissionExpiry || {}).forEach((personId) => {
        const expiry = doc.personPermissionExpiry[personId];
        if (!expiry || Number(doc.personPermissions?.[personId] || 0) <= 0) return;
        if (Date.parse(expiry) <= now) {
          recordEndedGrant(doc, "person", personId);
          delete doc.personPermissions[personId];
          delete doc.personPermissionExpiry[personId];
          if (doc.publicPerson) delete doc.publicPerson[personId];
          changed += 1;
        }
      });
    });
    if (changed && save) persist();
    return changed;
  }

  function watchPermissionExpiry(onChange) {
    let timer;
    function schedule() {
      let next = Infinity;
      for (const doc of loadDocs()) {
        for (const [expiries, permissions] of [[doc.permissionExpiry, doc.permissions], [doc.personPermissionExpiry, doc.personPermissions]]) {
          for (const [target, expiry] of Object.entries(expiries || {})) {
            const time = Date.parse(expiry);
            if (permissions?.[target] > 0 && time < next) next = time;
          }
        }
      }
      window.clearTimeout(timer);
      // Browser timers use a signed 32-bit delay.
      if (next < Infinity) timer = window.setTimeout(checkExpiry, Math.min(2147483647, Math.max(0, next - Date.now())));
    }
    function checkExpiry() {
      if (purgeExpired()) onChange();
      schedule();
    }
    window.addEventListener("baige:library-store", schedule);
    window.addEventListener("storage", (event) => {
      if (event.key !== DOC_KEY) return;
      schedule();
      onChange();
    });
    window.addEventListener("focus", checkExpiry);
    schedule();
  }

  function migrateLegacyDocs(list) {
    return list.map((doc) => {
      const ownerDept = managerForCategory(doc.category).dept;
      const accessMode = doc.accessMode === "limited" ? "limited" : "public";
      const permissions = { ...(doc.permissions || {}) };
      const publicDept = accessMode === "limited" ? normalizePersonMap(doc.publicDept) : {};
      const publicPerson = accessMode === "limited" ? normalizePersonMap(doc.publicPerson) : {};
      permissions[ownerDept] = 4;
      if (accessMode === "limited") {
        DEPARTMENTS.forEach((dept) => {
          if (dept !== ownerDept && Number(permissions[dept]) === 0) permissions[dept] = 3;
          if (publicDept[dept]) permissions[dept] = 4;
        });
      }
      const personPermissions = { ...(doc.personPermissions || {}) };
      Object.keys(publicPerson).forEach((personId) => { personPermissions[personId] = 4; });
      return { ...doc, permissions, personPermissions, publicDept, publicPerson, autoOwner: ownerDept };
    });
  }

  function loadDocs() {
    if (cache) return cache;
    const raw = readStorage(DOC_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (validateStored(parsed)) {
          cache = parsed.map((doc, index) => normalizeDoc(doc, Number(doc.id) || index + 1));
          if (purgeExpired(false)) persist();
          return cache;
        }
      } catch { /* rebuild below */ }
    }
    const legacy = readStorage(LEGACY_DOC_KEY);
    if (legacy) {
      try {
        const parsed = JSON.parse(legacy);
        if (validateStored(parsed)) {
          cache = migrateLegacyDocs(parsed).map((doc, index) => normalizeDoc(doc, Number(doc.id) || index + 1));
          persist();
          return cache;
        }
      } catch { /* rebuild below */ }
    }
    cache = buildSeed();
    persist();
    return cache;
  }

  function persist() {
    if (!cache) return;
    writeStorage(DOC_KEY, JSON.stringify(cache));
    if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("baige:library-store", { detail: { docs: cache } }));
    }
  }

  function getCurrentDept() {
    const value = readStorage(DEPT_KEY);
    return DEPARTMENTS.includes(value) ? value : DEPARTMENTS[0];
  }
  function setCurrentDept(dept) {
    if (!DEPARTMENTS.includes(dept)) return;
    writeStorage(DEPT_KEY, dept);
    const current = readStorage(USER_KEY);
    if (!PEOPLE.some((person) => person.id === current && person.dept === dept)) {
      const first = PEOPLE.find((person) => person.dept === dept);
      if (first) writeStorage(USER_KEY, first.id);
    }
  }
  function peopleForDept(dept) {
    return grantPeople().filter((person) => person.dept === dept).map((person) => ({ ...person }));
  }
  function managerTypes(dept) {
    return allTypes().filter((category) => ownerFor(category) === dept);
  }
  function managerLabel(dept) {
    const manager = LIBRARY_MANAGERS.find((item) => item.dept === dept);
    return manager ? manager.label : dept;
  }
  function getManageDept() {
    const stored = readStorage(MANAGE_KEY);
    if (managerDepts().includes(stored)) return stored;
    const current = getCurrentDept();
    if (managerDepts().includes(current)) return current;
    return managerDepts()[0] || LIBRARY_MANAGERS[0].dept;
  }
  function setManageDept(dept) {
    if (!managerDepts().includes(dept)) return;
    writeStorage(MANAGE_KEY, dept);
  }
  // Department uploads are only visible to, and manageable by, their owning department.
  function uploadsForDept(dept) {
    if (!DEPARTMENTS.includes(dept)) return [];
    return loadDocs().filter((doc) => doc.source === "upload" && doc.ownerDept === dept);
  }
  // Permission management covers uploads and crawled documents of the department's categories.
  function managedDocs(dept) {
    if (!DEPARTMENTS.includes(dept)) return [];
    return loadDocs().filter((doc) => doc.ownerDept === dept);
  }
  function canManageDoc(id, dept) {
    if (!DEPARTMENTS.includes(dept)) return false;
    const doc = loadDocs().find((item) => Number(item.id) === Number(id));
    return Boolean(doc && doc.source === "upload" && doc.ownerDept === dept);
  }
  function getCurrentUser() {
    const dept = getCurrentDept();
    const current = readStorage(USER_KEY);
    const person = PEOPLE.find((item) => item.id === current && item.dept === dept);
    return person ? person.id : (PEOPLE.find((item) => item.dept === dept)?.id || "");
  }
  function setCurrentUser(id) {
    const person = PEOPLE.find((item) => item.id === id);
    if (!person) return;
    writeStorage(USER_KEY, id);
    writeStorage(DEPT_KEY, person.dept);
  }

  function addDocs(items) {
    const docs = loadDocs();
    let nextId = docs.reduce((max, doc) => Math.max(max, Number(doc.id) || 0), 0) + 1;
    const created = items.map((item) => {
      const title = String(item.title || item.name || "未命名文档").trim();
      const ownerDept = DEPARTMENTS.includes(item.ownerDept) ? item.ownerDept : getCurrentDept();
      const accessMode = item.accessMode === "limited" ? "limited" : "public";
      return normalizeDoc({
        ...item,
        title,
        ownerDept,
        accessMode,
        date: item.date || "2026-08-12",
        source: item.source || "upload",
        category: item.category || "其他",
        docType: item.docType || "文件",
        origin: item.origin || "upload",
        permissions: item.permissions || (accessMode === "limited" ? limitedPermissions(ownerDept) : blankPermissions(ownerDept)),
      }, nextId++);
    });
    docs.unshift(...created);
    persist();
    return created;
  }

  function updateDoc(id, patch) {
    const doc = loadDocs().find((item) => Number(item.id) === Number(id));
    if (!doc) return null;
    Object.assign(doc, patch);
    if (patch && patch.permissions) doc.permissions = normalizePermissions(patch.permissions, doc.ownerDept, doc.accessMode);
    if (patch && patch.permissionExpiry) doc.permissionExpiry = normalizeExpiry(patch.permissionExpiry);
    if (patch && patch.personPermissions) doc.personPermissions = normalizePermissionMap(patch.personPermissions);
    if (patch && patch.personPermissionExpiry) doc.personPermissionExpiry = normalizePersonMap(patch.personPermissionExpiry);
    persist();
    return doc;
  }

  function setPermissions(ids, dept, level, expiresAt = null) {
    const set = new Set((ids || []).map(Number));
    let count = 0;
    loadDocs().forEach((doc) => {
      if (!set.has(Number(doc.id)) || dept === doc.ownerDept) return;
      const max = doc.accessMode === "limited" ? 3 : 4;
      const value = Math.min(max, permissionLevel(level));
      recordEndedGrant(doc, "dept", dept, value);
      doc.explicitDept = { ...(doc.explicitDept || {}), [dept]: true };
      const expiry = value > 0 && expiresAt && !Number.isNaN(Date.parse(expiresAt)) ? new Date(expiresAt).toISOString() : null;
      doc.permissions = { ...normalizePermissions(doc.permissions, doc.ownerDept, doc.accessMode), [dept]: value };
      doc.permissionExpiry = { ...normalizeExpiry(doc.permissionExpiry), [dept]: expiry };
      if (doc.publicDept) delete doc.publicDept[dept];
      count += 1;
    });
    persist();
    return count;
  }

  function setPersonPermissions(ids, personId, level, expiresAt = null) {
    const set = new Set((ids || []).map(Number));
    const person = grantPeople().find((item) => item.id === personId);
    const docs = loadDocs().filter((doc) => set.has(Number(doc.id)));
    const requested = permissionLevel(level);
    if (person && requested > 0 && docs.some((doc) => requested < effectiveLevel(doc, person.dept))) {
      throw new Error('个人授权不能低于部门基础权限');
    }
    if (person && requested === 4 && docs.some((doc) => doc.accessMode === "limited")) {
      throw new Error('有限公开文档的个人下载只能通过全部公开');
    }
    docs.forEach((doc) => {
      const max = doc.accessMode === "limited" ? 3 : 4;
      const value = Math.max(0, Math.min(max, requested));
      recordEndedGrant(doc, "person", personId, value);
      const expiry = value > 0 && expiresAt && !Number.isNaN(Date.parse(expiresAt)) ? new Date(expiresAt).toISOString() : null;
      doc.personPermissions = { ...normalizePersonMap(doc.personPermissions), [personId]: value };
      doc.personPermissionExpiry = { ...normalizePersonMap(doc.personPermissionExpiry), [personId]: expiry };
      if (doc.publicPerson) delete doc.publicPerson[personId];
    });
    persist();
    return docs.length;
  }

  function setGrantMode(ids, kind, targetId, mode, level, expiresAt = null) {
    const set = new Set((ids || []).map(Number));
    const publicMode = mode === "public";
    const requested = permissionLevel(level);
    const expiry = (publicMode || requested > 0) && expiresAt && !Number.isNaN(Date.parse(expiresAt))
      ? new Date(expiresAt).toISOString()
      : null;
    const docs = loadDocs().filter((doc) => set.has(Number(doc.id)));
    if (kind === "person") {
      const person = grantPeople().find((item) => item.id === targetId);
      if (!person) throw new Error("该人员已停用或不存在，请重新选择。");
      if (person && !publicMode && requested > 0) {
        if (requested === 4 && docs.some((doc) => doc.accessMode === "limited")) {
          throw new Error('有限公开文档的个人下载只能通过全部公开');
        }
        if (docs.some((doc) => requested < effectiveLevel(doc, person.dept))) {
          throw new Error('个人授权不能低于部门基础权限');
        }
      }
      docs.forEach((doc) => {
        const value = publicMode ? 4 : Math.max(0, Math.min(doc.accessMode === "limited" ? 3 : 4, requested));
        recordEndedGrant(doc, "person", targetId, value, publicMode);
        doc.personPermissions = { ...normalizePersonMap(doc.personPermissions), [targetId]: value };
        doc.personPermissionExpiry = { ...normalizePersonMap(doc.personPermissionExpiry), [targetId]: value > 0 ? expiry : null };
        doc.publicPerson = normalizePersonMap(doc.publicPerson);
        if (publicMode && doc.accessMode === "limited") doc.publicPerson[targetId] = true;
        else delete doc.publicPerson[targetId];
      });
    } else {
      docs.forEach((doc) => {
        if (targetId === doc.ownerDept) return;
        const value = publicMode ? 4 : Math.max(0, Math.min(doc.accessMode === "limited" ? 3 : 4, requested));
        recordEndedGrant(doc, "dept", targetId, value, publicMode);
        doc.explicitDept = { ...(doc.explicitDept || {}), [targetId]: true };
        doc.permissions = { ...normalizePermissions(doc.permissions, doc.ownerDept, doc.accessMode), [targetId]: value };
        doc.permissionExpiry = { ...normalizeExpiry(doc.permissionExpiry), [targetId]: value > 0 ? expiry : null };
        doc.publicDept = normalizePersonMap(doc.publicDept);
        if (publicMode && doc.accessMode === "limited") doc.publicDept[targetId] = true;
        else delete doc.publicDept[targetId];
      });
    }
    persist();
    return docs.length;
  }

  function clearPermissions(ids, kind, targetId) {
    const set = new Set((ids || []).map(Number));
    let count = 0;
    loadDocs().forEach((doc) => {
      if (!set.has(Number(doc.id))) return;
      if (kind === "person") {
        recordEndedGrant(doc, "person", targetId);
        if (doc.personPermissions) delete doc.personPermissions[targetId];
        if (doc.personPermissionExpiry) delete doc.personPermissionExpiry[targetId];
        if (doc.publicPerson) delete doc.publicPerson[targetId];
      } else {
        if (targetId === doc.ownerDept) return;
        recordEndedGrant(doc, "dept", targetId);
        if (doc.explicitDept) delete doc.explicitDept[targetId];
        if (doc.permissions) delete doc.permissions[targetId];
        if (doc.permissionExpiry) delete doc.permissionExpiry[targetId];
        if (doc.publicDept) delete doc.publicDept[targetId];
      }
      count += 1;
    });
    persist();
    return count;
  }

  function removeDocs(ids) {
    const set = new Set((ids || []).map(Number));
    const docs = loadDocs();
    const kept = docs.filter((doc) => !set.has(Number(doc.id)));
    const removed = docs.length - kept.length;
    if (removed) {
      cache = kept;
      persist();
    }
    return removed;
  }

  function reset() {
    cache = buildSeed();
    persist();
    return cache;
  }

  window.BaigeLibraryStore = Object.freeze({
    get categories() { return allTypes(); },
    departments: DEPARTMENTS.slice(),
    get managers() { return managerList(); },
    ownerFor,
    managerDepts,
    get people() { return grantPeople().map((person) => ({ ...person })); },
    readerForAccount,
    authorizationDepartments,
    peopleForDept,
    managerForCategory,
    managerTypes,
    managerLabel,
    getManageDept,
    setManageDept,
    uploadsForDept,
    managedDocs,
    canManageDoc,
    loadDocs,
    getDoc: (id) => loadDocs().find((doc) => Number(doc.id) === Number(id)) || null,
    addDocs,
    updateDoc,
    setPermissions,
    setPersonPermissions,
    setGrantMode,
    clearPermissions,
    removeDocs,
    getCurrentDept,
    setCurrentDept,
    getCurrentUser,
    setCurrentUser,
    effectiveLevel,
    effectivePersonLevel,
    effectiveAccessLevel,
    permissionSummary,
    documentRights,
    isTrialAccess,
    isDeptPublicGrant,
    isPersonPublicGrant,
    purgeExpired,
    watchPermissionExpiry,
    reset,
  });
})();
