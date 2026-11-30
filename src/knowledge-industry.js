/* 后台「知识库管理 → 行业知识库」：卡片列表、搜索、全部/我创建的、新建与卡片菜单。 */
(() => {
  "use strict";

  const store = window.BaigeKnowledgeIndustryStore;
  if (!store) return;

  const $ = (sel) => document.querySelector(sel);
  const cards = window.BaigeKnowledgeAdminCards;
  const grid = $("#kiGrid");
  const empty = $("#kiEmpty");
  const total = $("#kiTotal");
  const toastEl = $("#kiToast");
  const modal = $("#kiModal");
  const mask = $("#kiMask");
  const description = $("#kiDesc");
  const formError = $("#kiError");
  const { MAX_LENGTH, LIMIT_MESSAGE, bindField } = window.BaigeKnowledgeDescriptionLimit;
  const syncDescription = bindField(description, $("#kiCount"), length => {
    if (length <= MAX_LENGTH && formError.textContent === LIMIT_MESSAGE) formError.textContent = "";
  });

  const state = { filter: "all", keyword: "", page: 1, size: 12, editing: null };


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

  function render() {
    cardMenu.close();
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / state.size));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * state.size;
    const pageItems = list.slice(start, start + state.size);

    grid.innerHTML = pageItems.map(item => cards.card(item, "kiMenu")).join("");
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

  /* 新建 / 编辑 */
  function openModal(id) {
    cardMenu.close();
    const item = id ? store.find(id) : null;
    if (id && !item) return;
    state.editing = id || null;
    $("#kiModalTitle").textContent = id ? "编辑知识库" : "新建知识库";
    $("#kiSave").textContent = id ? "保存" : "创建";
    $("#kiName").value = item ? item.name : "";
    description.value = item?.desc ?? "";
    formError.textContent = "";
    modal.hidden = false;
    mask.hidden = false;
    document.body.style.overflow = "hidden";
    syncDescription();
    modal.querySelector(".ki-modal-body").scrollTop = 0;
    $("#kiName").focus();
  }

  function closeModal() {
    modal.hidden = true;
    mask.hidden = true;
    document.body.style.overflow = "";
    const editing = state.editing;
    state.editing = null;
    if (!editing || !cardMenu.focusMore(editing)) $("#kiNew").focus({ preventScroll: true });
  }

  function submit(event) {
    if (event) event.preventDefault();
    const name = $("#kiName").value.trim();
    const desc = description.value;
    if (!name) {
      formError.textContent = "请填写知识库名称";
      $("#kiName").focus();
      return;
    }
    if (desc.length > MAX_LENGTH) {
      syncDescription();
      formError.textContent = LIMIT_MESSAGE;
      description.focus();
      return;
    }
    const duplicate = store.all().some((item) => item.name === name && item.id !== state.editing);
    if (duplicate) {
      formError.textContent = "已存在同名知识库，请换一个名称";
      $("#kiName").focus();
      return;
    }
    if (state.editing) {
      if (!store.update(state.editing, { name, desc })) {
        formError.textContent = "该知识库已被删除";
        return;
      }
      render();
      closeModal();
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

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!modal.hidden) closeModal();
  });
  window.addEventListener("storage", (event) => { if (event.key === store.KEY) render(); });

  const cardMenu = cards.bind(grid, $("#kiMenu"), store, { edit: openModal, remove: removeCard, render, toast });

  if (window.BaigeUI?.hydrate) window.BaigeUI.hydrate();
  render();

  window.BaigeKnowledgeIndustryPage = Object.freeze({ state, render, filtered });
})();
