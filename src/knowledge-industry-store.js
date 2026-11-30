/* 行业知识库管理：后台卡片列表的数据层（本地存储，演示用）。 */
(() => {
  "use strict";

  const { normalize: normalizeDescription } = window.BaigeKnowledgeDescriptionLimit;
  const KEY = "baige.knowledge.industry.v1";
  const OWNER = "系统管理员";
  const SEED = [
    {
      id: "kb-1",
      name: "船舶绿色转型与减排",
      desc: "船舶绿色转型与减排",
      owner: OWNER,
      count: 2,
      updatedAt: "2026-11-25 14:04:39",
    },
    {
      id: "kb-2",
      name: "自然资源与城乡生态知识库",
      desc: "土地矿产能源、城乡建设与住房保障、环境保护与节能、农业农村林业水利:要素保障、国土空间与城市更新、污染治理与双碳、乡村振兴与水利安全,支撑资源环境类项目分析",
      owner: OWNER,
      count: 0,
      updatedAt: "2026-11-20 15:22:45",
    },
    {
      id: "kb-3",
      name: "政务法治与安全外交知识库",
      desc: "综合政务(政务公开/应急/电子政务)、公安安全司法、对外事务、国防及其他:政府运行规则、法治与安全底线、外事与国防动员,支撑治理合规与综合兜底检索(含 1 篇扫描件)",
      owner: OWNER,
      count: 34,
      updatedAt: "2026-11-20 15:13:35",
    },
    {
      id: "kb-4",
      name: "民生保障与社会事业知识库",
      desc: "医疗卫生与医保、体育、劳动就业与社保、民政扶贫救灾、文化广电新闻出版、妇女儿童:公共服务与民生底线类文件,支撑社会事业与员工保障类分析(含 5 篇扫描件,保留原红头+公章)",
      owner: OWNER,
      count: 106,
      updatedAt: "2026-11-20 14:38:20",
    },
    {
      id: "kb-5",
      name: "宏观经济与财政金融知识库",
      desc: "宏观调控、财政税收、金融审计与国有资产监管:预算税费、银行证券保险、审计监督、宏观经济与国资体制,支撑经济运行与资金合规分析",
      owner: OWNER,
      count: 81,
      updatedAt: "2026-11-20 14:18:52",
    },
    {
      id: "kb-6",
      name: "产业科技与商贸市场知识库",
      desc: "工业交通、商贸流通、海关旅游、市场监管与科技教育:制造业与综合运输、内外贸与供销、市场秩序与安全生产、科技创新与教育知识产权,支撑产业与市场合规分析",
      owner: OWNER,
      count: 153,
      updatedAt: "2026-11-20 13:56:32",
    },
    {
      id: "kb-7",
      name: "行业标准",
      desc: "行业标准知识库",
      owner: OWNER,
      count: 7,
      updatedAt: "2026-10-22 18:10:03",
    },
  ];

  const clone = (value) => JSON.parse(JSON.stringify(value));

  const stamp = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw === null) return clone(SEED);
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : clone(SEED);
    } catch {
      return clone(SEED);
    }
  }

  const all = () => read().map((item) => ({ ...item, enabled: item.enabled !== false }));

  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* file:// 或隐私模式 */ }
    window.dispatchEvent(new CustomEvent("baige:knowledge-industry"));
    return list;
  }

  const find = (id) => all().find((item) => item.id === id) || null;

  function add(input) {
    const list = all();
    const item = {
      id: `kb-${Date.now()}`,
      name: String(input.name || "").trim(),
      desc: normalizeDescription(input.desc),
      owner: OWNER,
      count: 0,
      updatedAt: stamp(),
      enabled: true,
    };
    list.unshift(item);
    save(list);
    return item;
  }

  function update(id, input) {
    const list = all();
    const item = list.find((entry) => entry.id === id);
    if (!item) return null;
    if (Object.hasOwn(input, "name")) item.name = String(input.name || "").trim();
    if (Object.hasOwn(input, "desc")) item.desc = normalizeDescription(input.desc);
    if (typeof input.enabled === "boolean") item.enabled = input.enabled;
    item.updatedAt = stamp();
    save(list);
    return item;
  }

  function remove(id) {
    const list = all();
    const next = list.filter((entry) => entry.id !== id);
    save(next);
    return next.length !== list.length;
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }

  window.BaigeKnowledgeIndustryStore = Object.freeze({
    KEY, OWNER, SEED, all, save, find, add, update, remove, reset, stamp,
  });
})();
