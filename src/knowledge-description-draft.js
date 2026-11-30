(() => {
  "use strict";

  const LIMIT = window.BaigeKnowledgeDescriptionLimit.MAX_LENGTH;
  const uses = [
    "便于按主题梳理资料和查找相关内容。",
    "可用于归纳要点及查阅相关参考资料。",
    "便于围绕相关问题查阅资料、整理要点。",
  ];

  // 表单以 UTF-16 代码单元计数，截断时不拆开代理对。
  function fit(text, max) {
    const part = text.slice(0, max);
    return /[\uD800-\uDBFF]$/.test(part) ? part.slice(0, -1) : part;
  }

  function generate(input = {}, attempt = 0) {
    const data = input && typeof input === 'object' ? input : {};
    const clean = value => typeof value === "string" ? value.trim() : "";
    const name = clean(data.name);
    const dept = clean(data.dept);
    const desc = clean(data.desc);
    const number = Number(attempt);
    const variant = Number.isFinite(number) ? ((Math.trunc(number) % 3) + 3) % 3 : 0;

    if (desc && desc !== name) {
      // 沿用已知内容。重新编辑已采纳的建议时，替换这次生成的用途尾句。
      const previousUse = uses.find(use => desc.endsWith(use));
      const scope = (previousUse ? desc.slice(0, -previousUse.length).trim() : desc) || desc;
      const sentence = /[。！？.!?]$/.test(scope) ? scope : `${scope}。`;
      const suggestion = sentence + uses[variant];
      return suggestion.length <= LIMIT ? suggestion : fit(scope, LIMIT);
    }

    const subject = fit(name.replace(/知识库$/, "").trim() || name, 60) || "相关主题";
    const audience = dept && dept !== subject ? `面向${fit(dept, 50)}，` : "";
    const suggestions = [
      `${audience}以${subject}为主题，便于梳理相关知识和查阅资料。`,
      `${audience}聚焦${subject}，用于归纳主题要点及查找参考资料。`,
      `${audience}围绕${subject}，便于整理相关内容和回顾主题要点。`,
    ];
    return fit(suggestions[variant], LIMIT);
  }

  window.BaigeKnowledgeDescriptionDraft = Object.freeze({ generate });
})();
