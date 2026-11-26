/* 后台「知识库管理 → 部门知识库」：按部门分组的卡片列表、部门筛选、
   全部收起、新建/重命名/删除，以及卡片上的「问答权限」。 */
(() => {
  "use strict";

  const store = window.BaigeKnowledgeDepartmentStore;
  if (!store) return;

  const $ = (sel) => document.querySelector(sel);
  const groupsEl = $("#kdGroups");
  const emptyEl = $("#kdEmpty");
  const totalEl = $("#kdTotal");
  const toastEl = $("#kdToast");
  const modal = $("#kdModal");
  const mask = $("#kdMask");
  const menu = $("#kdMenu");
  const qaModal = $("#kdQaModal");

  const icon = (name) => (window.BaigeUI ? window.BaigeUI.icon(name) : "");
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  const CLOCK = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  const DOTS = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>';
  const CARET = '<svg class="kd-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  const state = {
    keyword: "",
    depts: new Set(),
    collapsed: new Set(),
    editing: null,
    menuId: "",
    qaId: "",
    iconKey: store.ICONS[0].key,
    iconTone: store.ICONS[0].tone,
    scopeTab: "person",
    qaDraft: { scope: "all", persons: [], depts: [] },
  };

  let toastTimer = 0;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  /* ---------- 列表 ---------- */

  function filtered() {
    const keyword = state.keyword.trim().toLowerCase();
    return store.all().filter((item) => {
      if (state.depts.size && !state.depts.has(item.dept)) return false;
      if (!keyword) return true;
      return item.name.toLowerCase().includes(keyword) || String(item.desc || "").toLowerCase().includes(keyword);
    });
  }

  function cardHTML(item) {
    const name = escapeHtml(item.name);
    return `<article class="ki-card kd-card" data-id="${escapeHtml(item.id)}">
      <button class="kd-trash" type="button" data-del="${escapeHtml(item.id)}" aria-label="删除知识库" title="删除">${icon("trash")}</button>
      <div class="ki-card-top">
        <span class="ki-icon kd-icon kd-tone-${escapeHtml(item.tone || "blue")}" aria-hidden="true">${icon(item.icon || "folder")}</span>
        <div class="ki-copy">
          <h3 class="ki-name" title="${name}">${name}</h3>
          <p class="kd-dept">${escapeHtml(item.dept)}</p>
        </div>
      </div>
      <div class="ki-meta"><b>${escapeHtml(item.owner)}</b><span>${Number(item.count) || 0} 篇文档</span></div>
      <div class="ki-foot-row kd-foot">
        <span class="ki-time">${CLOCK}${escapeHtml(item.updatedAt)}</span>
        <div class="kd-actions">
          <button class="kd-qa" type="button" data-qa="${escapeHtml(item.id)}">问答权限</button>
          <button class="ki-more" type="button" data-more="${escapeHtml(item.id)}" aria-label="更多操作">${DOTS}</button>
        </div>
      </div>
    </article>`;
  }

  function groupHTML(group) {
    const collapsed = state.collapsed.has(group.dept);
    const dept = escapeHtml(group.dept);
    return `<section class="kd-group${collapsed ? " is-collapsed" : ""}" data-group="${dept}">
      <div class="kd-group-head">
        <button class="kd-group-toggle" type="button" data-toggle="${dept}" aria-expanded="${!collapsed}">
          ${CARET}
          <span class="kd-group-name">${dept}</span>
          <span class="kd-group-count">（${group.count} 个知识库）</span>
        </button>
        <button class="kd-group-collapse" type="button" data-toggle="${dept}">${collapsed ? "展开" : "收起"}</button>
      </div>
      <div class="kd-group-body">
        <div class="ki-grid kd-grid">${group.items.map(cardHTML).join("")}</div>
      </div>
    </section>`;
  }

  function render() {
    const list = filtered();
    const groups = store.groups(list);
    groupsEl.innerHTML = groups.map(groupHTML).join("");
    groupsEl.hidden = groups.length === 0;
    emptyEl.hidden = groups.length > 0;

    const deptCount = new Set(list.map((item) => item.dept)).size;
    totalEl.textContent = `共 ${list.length} 个知识库 · ${deptCount} 个部门`;
    renderFilter();
    syncCollapseButton();
  }

  /* ---------- 部门筛选 ---------- */

  function renderFilter() {
    const counts = store.counts();
    $("#kdDeptRows").innerHTML = store.DEPTS.map((dept) => `<label class="kd-dept-row">
        <input type="checkbox" data-dept="${escapeHtml(dept)}"${state.depts.has(dept) ? " checked" : ""}>
        <span>${escapeHtml(dept)}</span><em>${counts[dept] || 0}</em>
      </label>`).join("");
    $("#kdOrgAll").checked = state.depts.size === 0;
    $("#kdFilterLabel").textContent = state.depts.size === 0
      ? "全部部门"
      : state.depts.size === 1 ? [...state.depts][0] : `${state.depts.size} 个部门`;
  }

  function toggleFilter(open) {
    const panel = $("#kdFilterPanel");
    panel.hidden = open === undefined ? !panel.hidden : !open;
    $("#kdFilterBtn").setAttribute("aria-expanded", String(!panel.hidden));
  }

  /* ---------- 收起 ---------- */

  function syncCollapseButton() {
    const groups = store.groups(filtered());
    const allCollapsed = groups.length > 0 && groups.every((group) => state.collapsed.has(group.dept));
    $("#kdCollapseAll").textContent = allCollapsed ? "全部展开" : "全部收起";
  }

  function toggleGroup(dept) {
    if (state.collapsed.has(dept)) state.collapsed.delete(dept);
    else state.collapsed.add(dept);
    render();
  }

  /* ---------- 新建 / 重命名 ---------- */

  function fillDeptOptions() {
    $("#kdDept").insertAdjacentHTML("beforeend", store.DEPTS
      .map((dept) => `<option value="${escapeHtml(dept)}">${escapeHtml(dept)}</option>`)
      .join(""));
  }

  function renderIconPicker() {
    $("#kdIcons").innerHTML = store.ICONS.map((option) => {
      const active = option.key === state.iconKey && option.tone === state.iconTone;
      return `<button class="kd-icon-opt kd-tone-${option.tone}${active ? " is-active" : ""}" type="button"
        role="radio" aria-checked="${active}" aria-label="${option.label}"
        data-icon-key="${option.key}" data-icon-tone="${option.tone}">${icon(option.key)}</button>`;
    }).join("");
  }

  function openModal(id) {
    closeMenu();
    state.editing = id || null;
    const item = id ? store.find(id) : null;
    $("#kdModalTitle").textContent = id ? "重命名知识库" : "新建知识库";
    $("#kdSave").textContent = id ? "保存" : "确定";
    $("#kdDept").value = item ? item.dept : (state.depts.size === 1 ? [...state.depts][0] : "");
    $("#kdName").value = item ? item.name : "";
    $("#kdDesc").value = item ? item.desc : "";
    state.iconKey = item ? item.icon : store.ICONS[0].key;
    state.iconTone = item ? item.tone : store.ICONS[0].tone;
    $("#kdError").textContent = "";
    renderIconPicker();
    updateCount();
    modal.hidden = false;
    mask.hidden = false;
    document.body.style.overflow = "hidden";
    $("#kdName").focus();
  }

  function closeModal() {
    modal.hidden = true;
    mask.hidden = true;
    document.body.style.overflow = "";
    state.editing = null;
  }

  function updateCount() {
    const length = Array.from($("#kdDesc").value).length;
    $("#kdCount").textContent = `${length} / 200`;
  }

  function submit(event) {
    if (event) event.preventDefault();
    const dept = $("#kdDept").value;
    const name = $("#kdName").value.trim();
    const desc = $("#kdDesc").value.trim();
    if (!dept) { $("#kdError").textContent = "请选择所属部门"; $("#kdDept").focus(); return; }
    if (!name) { $("#kdError").textContent = "请填写知识库名称"; $("#kdName").focus(); return; }
    if (!desc) { $("#kdError").textContent = "请填写知识库描述"; $("#kdDesc").focus(); return; }
    const duplicate = store.all().some((item) => item.name === name && item.id !== state.editing);
    if (duplicate) { $("#kdError").textContent = "已存在同名知识库，请换一个名称"; $("#kdName").focus(); return; }

    if (state.editing) {
      store.update(state.editing, { name, desc, dept, icon: state.iconKey, tone: state.iconTone });
      closeModal();
      render();
      toast("知识库已更新");
      return;
    }
    store.add({ name, desc, dept, icon: state.iconKey, tone: state.iconTone });
    closeModal();
    state.keyword = "";
    state.depts.clear();
    $("#kdKeyword").value = "";
    state.collapsed.delete(dept);
    render();
    toast("知识库已创建");
  }

  /* ---------- 卡片菜单 ---------- */

  function openMenu(button, id) {
    state.menuId = id;
    const rect = button.getBoundingClientRect();
    menu.hidden = false;
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    let left = rect.right - width;
    let top = rect.bottom + 4;
    if (top + height > window.innerHeight - 8) top = rect.top - height - 4;
    if (left < 8) left = 8;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  function closeMenu() {
    menu.hidden = true;
    state.menuId = "";
  }

  function removeCard(id) {
    const item = store.find(id);
    if (!item) return;
    if (!window.confirm(`删除知识库「${item.name}」？该操作不可撤销。`)) return;
    store.remove(id);
    render();
    toast("知识库已删除");
  }

  /* ---------- 问答权限 ---------- */

  function renderChips() {
    const { persons, depts } = state.qaDraft;
    const chips = [
      ...persons.map((id) => ({ type: "person", id, label: (store.PEOPLE.find((p) => p.id === id) || {}).name || id })),
      ...depts.map((name) => ({ type: "dept", id: name, label: name })),
    ];
    $("#kdChips").innerHTML = chips.map((chip) => `<span class="kd-chip">${escapeHtml(chip.label)}<button type="button" data-chip="${chip.type}" data-value="${escapeHtml(chip.id)}" aria-label="移除">×</button></span>`).join("");
    const empty = chips.length === 0;
    const trigger = $("#kdScopeTrigger");
    trigger.classList.toggle("is-filled", !empty);
    $("#kdScopeLabel").textContent = empty ? "请选择授权范围" : `已选 ${chips.length} 项`;
  }

  function renderScopeList() {
    document.querySelectorAll(".kd-scope-tab").forEach((tab) => {
      const active = tab.dataset.scopeTab === state.scopeTab;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    if (state.scopeTab === "person") {
      $("#kdScopeList").innerHTML = store.PEOPLE.map((person) => `<label class="kd-scope-opt">
          <input type="checkbox" data-scope-person="${escapeHtml(person.id)}"${state.qaDraft.persons.includes(person.id) ? " checked" : ""}>
          <span>${escapeHtml(person.name)}</span><small>${escapeHtml(person.dept)}</small>
        </label>`).join("");
      return;
    }
    $("#kdScopeList").innerHTML = store.DEPTS.map((dept) => `<label class="kd-scope-opt">
        <input type="checkbox" data-scope-dept="${escapeHtml(dept)}"${state.qaDraft.depts.includes(dept) ? " checked" : ""}>
        <span>${escapeHtml(dept)}</span>
      </label>`).join("");
  }

  function syncScopeVisible() {
    $("#kdScope").hidden = state.qaDraft.scope !== "part";
    if (state.qaDraft.scope !== "part") {
      $("#kdScopePanel").hidden = true;
      $("#kdScopeTrigger").setAttribute("aria-expanded", "false");
    }
  }

  function openQa(id) {
    closeMenu();
    const item = store.find(id);
    if (!item) return;
    state.qaId = id;
    state.scopeTab = "person";
    state.qaDraft = {
      scope: item.qaScope === "part" ? "part" : "all",
      persons: [...(item.qaPersons || [])],
      depts: [...(item.qaDepts || [])],
    };
    document.querySelectorAll('input[name="kdQaScope"]').forEach((radio) => { radio.checked = radio.value === state.qaDraft.scope; });
    $("#kdQaError").textContent = "";
    $("#kdScopePanel").hidden = true;
    $("#kdScopeTrigger").setAttribute("aria-expanded", "false");
    syncScopeVisible();
    renderScopeList();
    renderChips();
    qaModal.hidden = false;
    mask.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeQa() {
    qaModal.hidden = true;
    mask.hidden = true;
    document.body.style.overflow = "";
    state.qaId = "";
  }

  function submitQa(event) {
    if (event) event.preventDefault();
    if (state.qaDraft.scope === "part" && !state.qaDraft.persons.length && !state.qaDraft.depts.length) {
      $("#kdQaError").textContent = "请选择授权范围";
      $("#kdScopeTrigger").focus();
      return;
    }
    store.update(state.qaId, {
      qaScope: state.qaDraft.scope,
      qaPersons: state.qaDraft.scope === "part" ? [...state.qaDraft.persons] : [],
      qaDepts: state.qaDraft.scope === "part" ? [...state.qaDraft.depts] : [],
    });
    closeQa();
    render();
    toast("问答权限已保存");
  }

  /* ---------- 事件 ---------- */

  $("#kdKeyword").addEventListener("input", (event) => {
    state.keyword = event.target.value;
    render();
  });

  $("#kdSmart").addEventListener("click", () => {
    state.keyword = $("#kdKeyword").value.trim();
    if (!state.keyword) {
      toast("请输入知识库名称");
      $("#kdKeyword").focus();
      return;
    }
    render();
    toast(`已按「${state.keyword}」筛选`);
  });

  $("#kdFilterBtn").addEventListener("click", (event) => {
    event.stopPropagation();
    toggleFilter();
  });
  $("#kdOrgAll").addEventListener("change", () => {
    state.depts.clear();
    render();
  });
  $("#kdDeptRows").addEventListener("change", (event) => {
    const dept = event.target.dataset.dept;
    if (!dept) return;
    if (event.target.checked) state.depts.add(dept);
    else state.depts.delete(dept);
    if (state.depts.size === store.DEPTS.length) state.depts.clear();
    render();
  });

  $("#kdCollapseAll").addEventListener("click", () => {
    const groups = store.groups(filtered());
    const allCollapsed = groups.length > 0 && groups.every((group) => state.collapsed.has(group.dept));
    state.collapsed.clear();
    if (!allCollapsed) groups.forEach((group) => state.collapsed.add(group.dept));
    render();
  });

  $("#kdNew").addEventListener("click", () => openModal(""));

  groupsEl.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-toggle]");
    if (toggle) { toggleGroup(toggle.dataset.toggle); return; }
    const more = event.target.closest("[data-more]");
    if (more) { openMenu(more, more.dataset.more); return; }
    const qa = event.target.closest("[data-qa]");
    if (qa) { openQa(qa.dataset.qa); return; }
    const del = event.target.closest("[data-del]");
    if (del) { closeMenu(); removeCard(del.dataset.del); }
  });

  menu.addEventListener("click", (event) => {
    const action = event.target.closest("[data-menu]")?.dataset.menu;
    const id = state.menuId;
    if (!action || !id) return;
    closeMenu();
    if (action === "rename") openModal(id);
    if (action === "delete") removeCard(id);
  });

  modal.addEventListener("submit", submit);
  $("#kdCancel").addEventListener("click", closeModal);
  $("#kdClose").addEventListener("click", closeModal);
  $("#kdDesc").addEventListener("input", updateCount);
  $("#kdDept").addEventListener("change", () => { $("#kdError").textContent = ""; });
  $("#kdIcons").addEventListener("click", (event) => {
    const option = event.target.closest("[data-icon-key]");
    if (!option) return;
    state.iconKey = option.dataset.iconKey;
    state.iconTone = option.dataset.iconTone;
    renderIconPicker();
  });

  qaModal.addEventListener("submit", submitQa);
  $("#kdQaCancel").addEventListener("click", closeQa);
  $("#kdQaClose").addEventListener("click", closeQa);

  document.querySelectorAll('input[name="kdQaScope"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      state.qaDraft.scope = radio.value;
      $("#kdQaError").textContent = "";
      syncScopeVisible();
    });
  });

  $("#kdScopeTrigger").addEventListener("click", (event) => {
    event.stopPropagation();
    const panel = $("#kdScopePanel");
    panel.hidden = !panel.hidden;
    $("#kdScopeTrigger").setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) renderScopeList();
  });

  document.querySelectorAll(".kd-scope-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.scopeTab = tab.dataset.scopeTab;
      renderScopeList();
    });
  });

  $("#kdScopeList").addEventListener("change", (event) => {
    const person = event.target.dataset.scopePerson;
    const dept = event.target.dataset.scopeDept;
    if (person) {
      if (event.target.checked) state.qaDraft.persons.push(person);
      else state.qaDraft.persons = state.qaDraft.persons.filter((id) => id !== person);
    }
    if (dept) {
      if (event.target.checked) state.qaDraft.depts.push(dept);
      else state.qaDraft.depts = state.qaDraft.depts.filter((name) => name !== dept);
    }
    $("#kdQaError").textContent = "";
    renderChips();
  });

  $("#kdScopeClear").addEventListener("click", () => {
    state.qaDraft.persons = [];
    state.qaDraft.depts = [];
    renderScopeList();
    renderChips();
  });

  $("#kdChips").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-chip]");
    if (!chip) return;
    if (chip.dataset.chip === "person") state.qaDraft.persons = state.qaDraft.persons.filter((id) => id !== chip.dataset.value);
    else state.qaDraft.depts = state.qaDraft.depts.filter((name) => name !== chip.dataset.value);
    renderScopeList();
    renderChips();
  });

  mask.addEventListener("click", () => {
    if (!qaModal.hidden) { closeQa(); return; }
    if (!modal.hidden) closeModal();
  });

  document.addEventListener("click", (event) => {
    if (!menu.hidden && !event.target.closest("#kdMenu") && !event.target.closest("[data-more]")) closeMenu();
    if (!$("#kdFilterPanel").hidden && !event.target.closest("#kdFilter")) toggleFilter(false);
    if (!$("#kdScopePanel").hidden && !event.target.closest("#kdScope") && !event.target.closest("#kdScopePanel")) {
      $("#kdScopePanel").hidden = true;
      $("#kdScopeTrigger").setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!menu.hidden) { closeMenu(); return; }
    if (!$("#kdScopePanel").hidden) { $("#kdScopePanel").hidden = true; return; }
    if (!qaModal.hidden) { closeQa(); return; }
    if (!modal.hidden) closeModal();
  });

  window.addEventListener("resize", closeMenu);
  window.addEventListener("scroll", closeMenu, true);
  window.addEventListener("storage", (event) => { if (event.key === store.KEY) render(); });

  if (window.BaigeUI?.hydrate) window.BaigeUI.hydrate();
  fillDeptOptions();
  render();

  window.BaigeKnowledgeDepartmentPage = Object.freeze({ state, render, filtered });
})();
