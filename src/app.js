(() => {
  "use strict";
  const { navigation, tools, findNavItem } = window.BaigeData;
  const { icon, escapeHtml } = window.BaigeUI;
  const policy = window.BaigePermissions;
  const previewUserId = policy.previewUserId;
  const rolePreview = typeof previewUserId === "string";
  const roleScoped = Boolean(policy.roleQuery);
  const navRoot = document.querySelector("#navigation");
  const host = document.querySelector("#pageHost");
  const shell = document.querySelector(".app-shell");
  // Collapsible groups start collapsed; a route deep link expands only its own parent.
  const state = { activeId: "home", activeChild: "", expanded: new Set() };
  // Keep each document mounted so its inputs and tool tabs survive menu changes.
  const pages = new Map();
  let rightsReturnRoute = null;
  const discoverableGroups = new Set(["qa", "frontier"]);
  const sidebarIcons = { qa: "question", intel: "newspaper" };
  const childIcons = new Map([
    ["对话", "chat"], ["智能问数", "chart"],
    ["全球鹰", "globe"], ["智研通", "search"],
    ["标准编制", "standard"], ["专利编制", "award"],
    ["数据标注平台", "pen"], ["爬虫平台", "branch"], ["数据中台", "database"],
  ]);

  function navAccess(id, child = "") {
    if (policy.canOpen(id, child)) return "";
    const store = window.BaigePermissionStore;
    const applicant = store?.currentApplicant();
    const key = applicant && store.applicantKey?.(applicant);
    const pending = key && store.hasPending(key, id, child);
    const status = pending ? "审核中" : "待申请";
    return `<span class="subnav-access">${status}</span>`;
  }

  function renderNavigation() {
    const sections = new Set();
    const discoverAll = Boolean(policy.externalAccount);
    navRoot.innerHTML = navigation.filter((item) => !item.adminOnly && (discoverAll || policy.canOpen(item.id) || (!roleScoped && discoverableGroups.has(item.id)))).map((item) => {
      const active = state.activeId === item.id;
      const expanded = state.expanded.has(item.id);
      // datasets exposes detail routes without showing eight items in the sidebar.
      const hasSubnav = Boolean(item.children?.length) && item.subnav !== false;
      const section = item.id === "home" ? "" : ["qa", "knowledge", "writing", "library", "intel", "analysis"].includes(item.id) ? "知识与研究" : "工具与平台";
      const sectionLabel = sections.has(section) ? "" : section;
      sections.add(section);
      return `${sectionLabel ? `<div class="nav-section-label">${sectionLabel}</div>` : ""}<div class="nav-group">
        <button class="nav-item ${active ? "is-active" : ""}" data-nav="${item.id}" title="${item.label}" ${hasSubnav ? `aria-expanded="${expanded}" aria-controls="sub-${item.id}"` : ""} ${active && (!state.activeChild || !hasSubnav) ? 'aria-current="page"' : ""}>
        ${icon(sidebarIcons[item.id] || item.icon)}<span class="nav-label">${item.label}</span>${discoverAll ? navAccess(item.id) : ""}${hasSubnav ? `<span class="nav-chevron ${expanded ? "is-open" : ""}">${icon("chevron")}</span>` : ""}</button>
        ${hasSubnav ? `<div class="subnav" id="sub-${item.id}" ${expanded ? "" : "hidden"}>${item.children.filter((child) => discoverAll || (!roleScoped && discoverableGroups.has(item.id)) || policy.canOpen(item.id, child)).map((child) => {
          const locked = !policy.canOpen(item.id, child);
          const access = discoverAll ? navAccess(item.id, child) : locked ? '<span class="subnav-access">需申请</span>' : "";
          return `<button class="subnav-item ${active && state.activeChild === child ? "is-active" : ""}" ${active && state.activeChild === child ? 'aria-current="page"' : ""} data-parent="${item.id}" data-child="${escapeHtml(child)}">${icon(childIcons.get(child) || item.icon)}<span class="nav-label">${escapeHtml(child)}</span>${access}</button>`;
        }).join("")}</div>` : ""}</div>`;
    }).join("");
  }

  function normalizeRoute(id, child = "") {
    const item = findNavItem(id);
    if (!item) return null;
    const allowed = id === "smart-tools" ? tools.some((tool) => tool.name === child) : item.children?.includes(child);
    return { id, child: typeof child === "string" && allowed ? child : "" };
  }

  function openFeatureApplication(application, source) {
    if (!policy.canApplyForFeatures || !window.BaigePermissionCenter || typeof application?.route !== "string") return false;
    const { route, child = "" } = application;
    const item = findNavItem(route);
    if (!item || item.adminOnly || typeof child !== "string" || (child && !policy.childNames(route).includes(child))) return false;
    window.BaigePermissionCenter.open({ route, child });
    if (source) {
      document.querySelector("#permissionCenterDialog")?.addEventListener("close", () => {
        source.postMessage({ type: "baige:permission-return" }, "*");
      }, { once: true });
    }
    return true;
  }

  function validQuestion(id, child, question) {
    if (id !== "qa" || child !== "对话" || typeof question !== "string") return "";
    const text = question.trim();
    return text.length <= 16000 ? text : "";
  }

  function validSources(ids) {
    if (ids === undefined) return [];
    const known = window.BaigeData.knowledgeBases;
    if (!Array.isArray(ids) || !ids.length || ids.length > 32 || ids.some(id => !known.some(item => item.id === id))) return null;
    return [...new Set(ids)];
  }

  const toolGrants = () => tools.filter(tool => policy.canOpen("smart-tools", tool.name)).map(tool => tool.name);

  function activateFrame(page) {
    if (!page?.ready) return;
    page.element.contentWindow.postMessage({
      type: "baige:activate", pageId: state.activeId,
      child: state.activeChild, focusSearch: page.focusSearch,
      ...(roleScoped && state.activeId === "smart-tools"
        ? { allowedChildren: page.allowedTools } : {}),
      ...(roleScoped && state.activeId === "home"
        ? { roleMenus: ["home", ...window.BaigeIamStore.effectiveMenus(previewUserId ?? policy.accountUserId)] } : {}),
      ...(page.question ? { question: page.question } : {}),
      ...(page.question && page.knowledgeBaseIds.length ? { knowledgeBaseIds: page.knowledgeBaseIds } : {}),
      ...(page.openHomeSettings ? { openHomeSettings: true } : {}),
    }, "*");
    page.focusSearch = false;
    page.question = "";
    page.knowledgeBaseIds = [];
    page.openHomeSettings = false;
  }

  function setPage(id, child = "", { fromHistory = false, focusSearch = false, question = "", knowledgeBaseIds, openHomeSettings = false } = {}) {
    const route = normalizeRoute(id, child);
    if (!route) return;
    if (roleScoped && !policy.canOpen("home")) return;
    if (!policy.canOpen(route.id, route.child)) {
      const name = route.child || findNavItem(route.id).label;
      if (!pages.size) setPage("home");
      else if (fromHistory) {
        const currentHash = `#${state.activeId}${state.activeChild ? `/${encodeURIComponent(state.activeChild)}` : ""}`;
        if (location.hash !== currentHash) window.history.replaceState(null, "", currentHash);
      }
      if (policy.externalAccount && openFeatureApplication({ route: route.id, child: route.child })) return;
      window.alert(policy.canApplyForFeatures ? `「${name}」暂未开通。请前往首页的「了解平台功能」申请权限。` : `当前演示用户尚未获得「${name}」的访问权限。`);
      return;
    }
    const item = findNavItem(route.id);
    if (item.adminOnly) {
      location.href = "./admin.html#settings";
      return;
    }
    if (route.id === "library" && route.child === "百舸权益" &&
        (state.activeId !== "library" || state.activeChild !== "百舸权益")) {
      rightsReturnRoute = { id: state.activeId, child: state.activeChild };
    }
    if (item.children && !route.child && item.autoChild !== false) route.child = item.children.find((name) => policy.canOpen(item.id, name)) || "";
    for (const [key, page] of pages) {
      if (key !== route.id && !page.element.hidden) {
        page.question = "";
        page.knowledgeBaseIds = [];
        page.openHomeSettings = false;
        page.element.contentWindow.postMessage({ type: "baige:deactivate", pageId: key }, "*");
        page.element.hidden = true;
      }
    }
    state.activeId = route.id;
    state.activeChild = route.child;
    if (item.children && item.subnav !== false) state.expanded.add(item.id);
    const pageFile = item.files?.[route.child] || item.file;
    let page = pages.get(item.id);
    if (page && page.file !== pageFile) {
      page.element.remove();
      pages.delete(item.id);
      page = null;
    }
    if (!page) {
      const frame = document.createElement("iframe");
      frame.className = "page-frame";
      frame.title = route.child || item.label;
      const accountQuery = roleScoped ? `${pageFile.includes("?") ? "&" : "?"}${policy.roleQuery}` : "";
      frame.src = `${pageFile}${accountQuery}${route.child ? `#${encodeURIComponent(route.child)}` : ""}`;
      page = { element: frame, file: pageFile, ready: false, focusSearch: false, question: "", knowledgeBaseIds: [], openHomeSettings: false };
      pages.set(item.id, page);
      host.append(frame);
    } else {
      page.element.title = route.child || item.label;
    }
    page.child = route.child;
    if (roleScoped && route.id === "smart-tools") page.allowedTools = toolGrants();
    page.focusSearch ||= focusSearch;
    // Keep the question out of URL/history and discard it after one delivery.
    const sources = validSources(knowledgeBaseIds);
    page.question = sources === null ? "" : validQuestion(route.id, route.child, question);
    page.knowledgeBaseIds = page.question ? sources : [];
    page.openHomeSettings = route.id === "home" && openHomeSettings === true;
    page.element.hidden = false;
    document.title = `${route.child || item.label} · 百舸数智平台`;
    renderNavigation();
    activateFrame(page);
    const hash = `#${route.id}${route.child ? `/${encodeURIComponent(route.child)}` : ""}`;
    if (!fromHistory && location.hash !== hash) location.hash = hash;
  }

  // file:// documents have opaque origins. Accept messages only from the exact
  // child window registered for a known route, and validate every route value.
  window.addEventListener("message", (event) => {
    const message = event.data;
    if (!message || typeof message !== "object") return;
    if (message.type === "baige:permission-apply") {
      const home = pages.get("home");
      if (state.activeId === "home" && home && event.source === home.element.contentWindow) {
        openFeatureApplication(message.application, home.element.contentWindow);
      }
      return;
    }
    const page = pages.get(message.pageId);
    if (!page || event.source !== page.element.contentWindow) return;
    if (message.type === "baige:ready") {
      page.ready = true;
      if (message.pageId === state.activeId) activateFrame(page);
    } else if (message.type === "baige:navigate" && message.pageId === state.activeId) {
      setPage(message.id, message.child, { focusSearch: message.focusSearch === true, question: message.question, knowledgeBaseIds: message.knowledgeBaseIds });
    } else if (message.type === "baige:home-settings-closed" && message.pageId === "home" && state.activeId === "home") {
      document.querySelector("#accountTrigger")?.focus({ preventScroll: true });
    } else if (message.type === "baige:library-rights-back" && message.pageId === "library" &&
        state.activeId === "library" && state.activeChild === "百舸权益" && !rolePreview) {
      const previous = rightsReturnRoute;
      rightsReturnRoute = null;
      const fromHash = location.hash;
      if (previous && policy.canOpen(previous.id, previous.child)) setPage(previous.id, previous.child);
      else setPage("library");
      const reopen = () => document.dispatchEvent(new CustomEvent("baige:reopen-library-rights-menu"));
      if (location.hash === fromHash) reopen();
      else window.addEventListener("hashchange", reopen, { once: true });
    }
  });

  document.addEventListener("baige:home-settings", () => setPage("home-settings"));
  document.addEventListener("baige:open-library-rights", () => {
    if (rolePreview || (state.activeId === "library" && state.activeChild === "百舸权益")) return;
    setPage("library", "百舸权益");
  });

  navRoot.addEventListener("click", (event) => {
    const child = event.target.closest("[data-child]");
    if (child) {
      const parent = child.dataset.parent;
      const name = child.dataset.child;
      setPage(parent, name);
      const current = [...navRoot.querySelectorAll("[data-child]")].find((node) => node.dataset.parent === parent && node.dataset.child === name);
      current?.focus();
      return;
    }
    const button = event.target.closest("[data-nav]");
    if (!button) return;
    const item = findNavItem(button.dataset.nav);
    const hasSubnav = Boolean(item.children?.length) && item.subnav !== false;
    if (hasSubnav) {
      shell.classList.remove("sidebar-collapsed");
      if (state.expanded.has(item.id)) state.expanded.delete(item.id);
      else state.expanded.add(item.id);
      renderNavigation();
    } else setPage(item.id);
    // renderNavigation replaces the buttons; keep keyboard focus on the same item.
    [...navRoot.querySelectorAll("[data-nav]")].find((node) => node.dataset.nav === item.id)?.focus();
  });
  const collapseButton = document.querySelector("#collapseButton");
  collapseButton.innerHTML = icon("panel");
  collapseButton.addEventListener("click", () => {
    const collapsed = shell.classList.toggle("sidebar-collapsed");
    collapseButton.setAttribute("aria-label", collapsed ? "展开导航" : "收起导航");
    collapseButton.title = collapsed ? "展开导航" : "收起导航";
  });
  document.querySelector(".brand").addEventListener("click", (event) => {
    event.preventDefault(); setPage("home");
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault(); setPage("smart-tools", "", { focusSearch: true });
    }
  });
  function readRoute() {
    try {
      const [id, ...parts] = location.hash.slice(1).split("/");
      return normalizeRoute(id, decodeURIComponent(parts.join("/"))) || { id: "home", child: "" };
    } catch { return { id: "home", child: "" }; }
  }
  window.addEventListener("hashchange", () => {
    const route = readRoute();
    if (route.id !== state.activeId || route.child !== state.activeChild) setPage(route.id, route.child, { fromHistory: true });
  });
  // 门户首页在控制台之外，顶栏的「返回首页」直接离开当前外壳。
  document.querySelector("#portalHomeTrigger")?.addEventListener("click", () => {
    location.href = "./portal.html";
  });
  if (roleScoped) {
    const iam = window.BaigeIamStore;
    const accountUnavailable = document.querySelector("#clientAccountUnavailable");
    let label;
    if (rolePreview) {
      const account = document.querySelector("#accountRoot");
      label = document.createElement("span");
      label.className = "role-preview-label";
      label.setAttribute("role", "status");
      const exit = document.createElement("a");
      exit.className = "topbar-home-button";
      exit.href = "./index.html";
      exit.textContent = "退出预览";
      account.hidden = true;
      account.before(label, exit);
    }
    let available = true;
    const updateAccountAccess = () => {
      const user = policy.accountFor(previewUserId ?? policy.accountUserId);
      const name = user?.nickname || user?.username || "用户不存在";
      if (label) label.textContent = `权限预览 · ${name}${user?.status === "disabled" ? "（已停用）" : ""}`;
      const wasAvailable = available;
      available = policy.canOpen("home");
      if (accountUnavailable) {
        accountUnavailable.hidden = available;
        accountUnavailable.textContent = user ? "当前演示账号已停用。" : "当前演示账号已不存在。";
      }
      const canKeepActive = policy.canOpen(state.activeId, state.activeChild);
      for (const [id, page] of pages) {
        if (policy.canOpen(id, page.child)) {
          if (id !== "smart-tools") continue;
          const nextTools = toolGrants();
          const revokedTool = page.allowedTools.some(name => !nextTools.includes(name));
          page.allowedTools = nextTools;
          if (id === state.activeId || !revokedTool) continue;
        }
        page.element.remove();
        pages.delete(id);
      }
      if (!available) renderNavigation();
      else if (!wasAvailable || !canKeepActive) setPage("home");
      else {
        renderNavigation();
        if (state.activeId === "smart-tools" || state.activeId === "home") activateFrame(pages.get(state.activeId));
      }
    };
    updateAccountAccess();
    iam?.subscribe(updateAccountAccess);
    window.addEventListener("baige:permission-store", () => {
      if (policy.externalAccount) updateAccountAccess();
    });
    window.addEventListener("pageshow", (event) => { if (event.persisted) updateAccountAccess(); });
  }
  const route = readRoute();
  setPage(route.id, route.child, { fromHistory: true });
})();
