/* 部门知识库管理：按部门分组的卡片列表数据层（本地存储，演示用）。 */
(() => {
  "use strict";

  const { normalize: normalizeDescription } = window.BaigeKnowledgeDescriptionLimit;
  const KEY = "baige.knowledge.department.v1";
  const OWNER = "系统管理员";
  const ORG = "中国船舶综合经济技术研究院";

  /* 部门清单决定分组顺序与「全部部门」树的内容。 */
  const DEPTS = ["科技部门", "经济研究中心", "情报研究所", "技术经济中心", "船级社规范所"];

  /* 图标库：首页/知识库卡片同一套线性图标，配五种品牌色调。 */
  const ICONS = [
    { key: "folder", tone: "blue", label: "文件夹" },
    { key: "file", tone: "cyan", label: "文档" },
    { key: "book", tone: "violet", label: "书籍" },
    { key: "database", tone: "teal", label: "数据库" },
    { key: "chart", tone: "amber", label: "图表" },
    { key: "layers", tone: "blue", label: "分层" },
    { key: "grid", tone: "violet", label: "格子" },
    { key: "compass", tone: "cyan", label: "罗盘" },
  ];

  /* 问答权限「部分人员」可选范围。 */
  const PEOPLE = [
    { id: "p1", name: "吴昊", dept: "科技部门" },
    { id: "p2", name: "张海宁", dept: "经济研究中心" },
    { id: "p3", name: "李明远", dept: "经济研究中心" },
    { id: "p4", name: "王振国", dept: "情报研究所" },
    { id: "p5", name: "陈静", dept: "技术经济中心" },
    { id: "p6", name: "赵磊", dept: "船级社规范所" },
  ];

  const SEED = [
    {
      id: "kbd-1",
      name: "科技部门",
      dept: "科技部门",
      desc: "科技部门",
      owner: "吴昊",
      count: 0,
      updatedAt: "2026-10-23 11:26:22",
      icon: "folder",
      tone: "blue",
      qaScope: "all",
      qaPersons: [],
      qaDepts: [],
    },
    {
      id: "kbd-2",
      name: "部门测试",
      dept: "科技部门",
      desc: "部门测试",
      owner: "吴昊",
      count: 0,
      updatedAt: "2026-10-22 19:12:35",
      icon: "file",
      tone: "cyan",
      qaScope: "all",
      qaPersons: [],
      qaDepts: [],
    },
    {
      id: "kbd-3",
      name: "船舶经济研究知识库",
      dept: "经济研究中心",
      desc: "造船市场、船价指数与航运周期研究，支撑经济性论证。",
      owner: OWNER,
      count: 28,
      updatedAt: "2026-11-20 14:18:52",
      icon: "chart",
      tone: "violet",
      qaScope: "all",
      qaPersons: [],
      qaDepts: [],
    },
    {
      id: "kbd-4",
      name: "市场与订单跟踪",
      dept: "经济研究中心",
      desc: "新船订单、交付节奏与主要船厂动态。",
      owner: "张海宁",
      count: 12,
      updatedAt: "2026-11-18 09:32:10",
      icon: "layers",
      tone: "blue",
      qaScope: "part",
      qaPersons: ["p2"],
      qaDepts: [],
    },
    {
      id: "kbd-5",
      name: "情报监测知识库",
      dept: "情报研究所",
      desc: "行业动态与竞对情报的日常监测汇总。",
      owner: OWNER,
      count: 46,
      updatedAt: "2026-11-19 16:05:41",
      icon: "compass",
      tone: "teal",
      qaScope: "all",
      qaPersons: [],
      qaDepts: [],
    },
  ];

  const clone = (value) => JSON.parse(JSON.stringify(value));

  function read() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw === null) return clone(SEED);
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : clone(SEED);
    } catch {
      return clone(SEED);
    }
  }

  function save(list) {
    const next = Array.isArray(list) ? list : [];
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* 隐私模式下写入失败时保持内存结果。 */
    }
    window.dispatchEvent(new CustomEvent("baige:knowledge-department", { detail: { list: next } }));
    return next;
  }

  const all = () => read().map((item) => ({
    ...item,
    enabled: item.enabled !== false,
    qaPersons: [...(item.qaPersons || [])],
    qaDepts: [...(item.qaDepts || [])],
  }));
  const find = (id) => all().find((item) => String(item.id) === String(id)) || null;

  function now() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function add(payload) {
    const list = all();
    const item = {
      id: `kbd-${Date.now()}`,
      name: String(payload.name || "").trim(),
      dept: DEPTS.includes(payload.dept) ? payload.dept : DEPTS[0],
      desc: normalizeDescription(payload.desc),
      owner: OWNER,
      count: 0,
      updatedAt: now(),
      enabled: true,
      icon: ICONS.some((icon) => icon.key === payload.icon) ? payload.icon : ICONS[0].key,
      tone: ICONS.some((icon) => icon.tone === payload.tone) ? payload.tone : ICONS[0].tone,
      qaScope: "all",
      qaPersons: [],
      qaDepts: [],
    };
    list.unshift(item);
    save(list);
    return item;
  }

  function update(id, patch) {
    const list = all();
    const index = list.findIndex((item) => String(item.id) === String(id));
    if (index < 0) return null;
    const details = Object.hasOwn(patch, "desc") ? { ...patch, desc: normalizeDescription(patch.desc) } : patch;
    list[index] = { ...list[index], ...details, id: list[index].id };
    save(list);
    return list[index];
  }

  function remove(id) {
    const list = all().filter((item) => String(item.id) !== String(id));
    save(list);
    return list;
  }

  /* 按部门分组：只返回有卡片的部门，顺序跟随 DEPTS。 */
  function groups(list = all()) {
    return DEPTS.map((dept) => {
      const items = list.filter((item) => item.dept === dept);
      return { dept, items, count: items.length };
    }).filter((group) => group.count > 0);
  }

  function counts() {
    const map = {};
    DEPTS.forEach((dept) => { map[dept] = 0; });
    all().forEach((item) => { if (map[item.dept] !== undefined) map[item.dept] += 1; });
    return map;
  }

  window.BaigeKnowledgeDepartmentStore = Object.freeze({
    KEY, ORG, OWNER, DEPTS, ICONS, PEOPLE, SEED,
    all, save, find, add, update, remove, groups, counts, now,
  });
})();
