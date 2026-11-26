/* 后台「知识库管理 → 行业知识库」：卡片列表、搜索、全部/我创建的、新建与卡片菜单。 */
(() => {
  "use strict";

  const store = window.BaigeKnowledgeIndustryStore;
  if (!store) return;

  const $ = (sel) => document.querySelector(sel);
  const grid = $("#kiGrid");
  const empty = $("#kiEmpty");
  const total = $("#kiTotal");
  const toastEl = $("#kiToast");
  const modal = $("#kiModal");
  const mask = $("#kiMask");
  const menu = $("#kiMenu");

  const state = { filter: "all", keyword: "", page: 1, size: 12, editing: null, menuId: "" };

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const CLOCK = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  const DOTS = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>';

  let toastTimer = 0;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function filtered() {
    const keyword = state.keyword.trim().toLowerCase();
    return store.all().filter((item) => {
      if (state.filter === "mine" && item.owner !== store.OWNER) return false;
      if (!keyword) return true;
      return item.name.toLowerCase().includes(keyword) || String(item.desc || "").toLowerCase().includes(keyword);
    });
  }

  function cardHTML(item) {
    const name = escapeHtml(item.name);
    const desc = escapeHtml(item.desc || "");
    return `<article class="ki-card" data-id="${escapeHtml(item.id)}">
      <div class="ki-card-top">
        <span class="ki-icon" aria-hidden="true">${window.BaigeUI ? window.BaigeUI.icon("folder") : ""}</span>
        <div class="ki-copy">
          <h3 class="ki-name" title="${name}">${name}</h3>
          ${desc ? `<p class="ki-desc">${desc}</p>` : ""}
        </div>
      </div>
      <div class="ki-meta"><b>${escapeHtml(item.owner)}</b><span>${Number(item.count) || 0} 篇文档</span></div>
      <div class="ki-foot-row">
        <span class="ki-time">${CLOCK}${escapeHtml(item.updatedAt)}</span>
        <button class="ki-more" type="button" data-more="${escapeHtml(item.id)}" aria-label="更多操作">${DOTS}</button>
      </div>
    </article>`;
  }

  function render() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / state.size));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * state.size;
    const pageItems = list.slice(start, start + state.size);

    grid.innerHTML = pageItems.map(cardHTML).join("");
    grid.hidden = pageItems.length === 0;
    empty.hidden = pageItems.length > 0;

    total.textContent = `共 ${list.length} 个知识库`;
    $("#kiPageNo").textContent = String(state.page);
    $("#kiPrev").disabled = state.page <= 1;
    $("#kiNext").disabled = state.page >= pages;
    $("#kiPageNo").classList.toggle("is-active", true);
  }

  function setFilter(filter) {
    state.filter = filter;
    state.page = 1;
    document.querySelectorAll(".ki-tab").forEach((tab) => {
      const active = tab.dataset.filter === filter;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    render();
  }

  /* 新建 / 重命名 */
  function openModal(id) {
    closeMenu();
    state.editing = id || null;
    const item = id ? store.find(id) : null;
    $("#kiModalTitle").textContent = id ? "重命名知识库" : "新建知识库";
    $("#kiSave").textContent = id ? "保存" : "创建";
    $("#kiName").value = item ? item.name : "";
    $("#kiDesc").value = item ? item.desc : "";
    $("#kiError").textContent = "";
    updateCount();
    modal.hidden = false;
    mask.hidden = false;
    document.body.style.overflow = "hidden";
    $("#kiName").focus();
  }

  function closeModal() {
    modal.hidden = true;
    mask.hidden = true;
    document.body.style.overflow = "";
    state.editing = null;
  }

  function updateCount() {
    const length = Array.from($("#kiDesc").value).length;
    $("#kiCount").textContent = `${length} / 200`;
  }

  function submit(event) {
    if (event) event.preventDefault();
    const name = $("#kiName").value.trim();
    const desc = $("#kiDesc").value.trim();
    if (!name) {
      $("#kiError").textContent = "请填写知识库名称";
      $("#kiName").focus();
      return;
    }
    const duplicate = store.all().some((item) => item.name === name && item.id !== state.editing);
    if (duplicate) {
      $("#kiError").textContent = "已存在同名知识库，请换一个名称";
      $("#kiName").focus();
      return;
    }
    if (state.editing) {
      store.update(state.editing, { name, desc });
      closeModal();
      render();
      toast("知识库已更新");
      return;
    }
    store.add({ name, desc });
    closeModal();
    state.filter = "all";
    state.keyword = "";
    state.page = 1;
    $("#kiKeyword").value = "";
    document.querySelectorAll(".ki-tab").forEach((tab) => {
      const active = tab.dataset.filter === "all";
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    render();
    toast("知识库已创建");
  }

  /* 卡片菜单 */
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

  /* 事件 */
  $("#kiKeyword").addEventListener("input", (event) => {
    state.keyword = event.target.value;
    state.page = 1;
    render();
  });
  $("#kiSmart").addEventListener("click", () => {
    state.keyword = $("#kiKeyword").value.trim();
    if (!state.keyword) {
      toast("请输入知识库名称");
      $("#kiKeyword").focus();
      return;
    }
    state.page = 1;
    render();
    toast(`已按「${state.keyword}」筛选`);
  });
  $("#kiNew").addEventListener("click", () => openModal(""));
  document.querySelectorAll(".ki-tab").forEach((tab) => {
    tab.addEventListener("click", () => setFilter(tab.dataset.filter));
  });

  grid.addEventListener("click", (event) => {
    const more = event.target.closest("[data-more]");
    if (more) { openMenu(more, more.dataset.more); return; }
  });

  menu.addEventListener("click", (event) => {
    const action = event.target.closest("[data-menu]")?.dataset.menu;
    const id = state.menuId;
    if (!action || !id) return;
    closeMenu();
    if (action === "rename") openModal(id);
    if (action === "delete") removeCard(id);
  });

  $("#kiPrev").addEventListener("click", () => { if (state.page > 1) { state.page -= 1; render(); } });
  $("#kiNext").addEventListener("click", () => {
    const pages = Math.max(1, Math.ceil(filtered().length / state.size));
    if (state.page < pages) { state.page += 1; render(); }
  });
  $("#kiSize").addEventListener("change", (event) => {
    state.size = Number(event.target.value) || 12;
    state.page = 1;
    render();
  });

  modal.addEventListener("submit", submit);
  $("#kiCancel").addEventListener("click", closeModal);
  $("#kiClose").addEventListener("click", closeModal);
  mask.addEventListener("click", closeModal);
  $("#kiDesc").addEventListener("input", updateCount);

  document.addEventListener("click", (event) => {
    if (!menu.hidden && !event.target.closest("#kiMenu") && !event.target.closest("[data-more]")) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!menu.hidden) { closeMenu(); return; }
    if (!modal.hidden) closeModal();
  });
  window.addEventListener("resize", closeMenu);
  window.addEventListener("scroll", closeMenu, true);
  window.addEventListener("storage", (event) => { if (event.key === store.KEY) render(); });

  if (window.BaigeUI?.hydrate) window.BaigeUI.hydrate();
  render();

  window.BaigeKnowledgeIndustryPage = Object.freeze({ state, render, filtered });
})();
