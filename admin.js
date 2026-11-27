(() => {
  "use strict";

  const INTERFACE_SRC = "pages/interface-admin.html?embed=admin&v=20261109-diagram-tools";
  const views = {
    "knowledge-industry": { src: "pages/knowledge-industry.html?embed=admin&v=20261125-knowledge", title: "行业知识库" },
    "knowledge-department": { src: "pages/knowledge-department.html?embed=admin&v=20261125-dept", title: "部门知识库" },
    files: { src: "pages/library-admin.html?embed=admin&view=files&v=20261117-types", title: "文件管理" },
    perm: { src: "pages/library-admin.html?embed=admin&view=perm&v=20261117-types", title: "权限管理" },
    category: { src: "pages/library-category.html?embed=admin&v=20261117-assign", title: "分类归属" },
    transfer: { src: "pages/data-transfer.html?embed=admin", title: "数据摆渡" },
    notices: { src: "pages/notice-admin.html?embed=admin&v=20261029-notice", title: "通知公告" },
    "portal-news": { src: "pages/portal-news-admin.html?embed=admin&v=20261111-news-admin", title: "动态发布" },
    consult: { src: "pages/consult-admin.html?embed=admin&v=20261111-consult", title: "留言咨询" },
    interface: { src: INTERFACE_SRC, title: "界面管理" },
    users: { src: "pages/user-admin.html?embed=admin&v=20261114-pagination", title: "用户管理" },
    registrations: { src: "pages/registration-admin.html?embed=admin&view=requests", title: "注册申请" },
    "registration-organizations": { src: "pages/registration-admin.html?embed=admin&view=organizations", title: "组织管理" },
    roles: { src: "pages/role-admin.html?embed=admin&v=20261116-role-simple", title: "角色管理" },
    "role-approval": { src: "pages/role-approval.html?embed=admin&v=20261116-role-simple", title: "角色授权审核" },
    access: { src: "pages/permission-review.html?embed=admin&v=20261127-registration-access", title: "权限审核" },
  };
  // 旧的 #features / #settings 仍可用，落到界面管理的对应页签。
  const legacyViews = {
    features: { src: `${INTERFACE_SRC}&view=features`, title: "界面管理" },
    settings: { src: `${INTERFACE_SRC}&view=settings`, title: "界面管理" },
  };
  if (window.BaigeUI) window.BaigeUI.hydrate();
  const nav = document.querySelector("#adminNav");
  const frame = document.querySelector("#adminFrame");
  const actorSelect = document.querySelector("#iamActor");
  const approvalControl = document.querySelector("#iamApprovalControl");
  const approvalSwitch = document.querySelector("#iamRoleApproval");
  const approvalStatus = document.querySelector("#iamApprovalStatus");
  const iam = window.BaigeIamStore;
  const buttons = [...nav.querySelectorAll("[data-admin-view]")];
  let activeView = "";
  let requestsView = "users";
  const requests = window.BaigeIamManagement.mountRequestsDrawer(views["role-approval"].src, () => {
    if (activeView === "users" || activeView === "roles") {
      frame.contentWindow.focus();
      frame.contentWindow.postMessage({ type: "baige:iam-requests-return" }, "*");
    }
  });

  const known = (value) => Object.hasOwn(views, value) || Object.hasOwn(legacyViews, value);

  function renderFromHash() {
    try {
      const [name, query] = location.hash.slice(1).split("?");
      const view = decodeURIComponent(name);
      const request = new URLSearchParams(query).get("request") || new URLSearchParams(location.search).get("request") || "";
      render(view, false, request);
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
      render("files", false);
    }
  }

  function showApprovalSetting() {
    if (!approvalControl) return;
    const enabled = iam.isRoleApprovalEnabled();
    approvalControl.hidden = iam.actor().kind !== "admin";
    approvalSwitch.checked = enabled;
    approvalStatus.textContent = enabled ? "开启" : "关闭";
  }

  function render(view, updateHistory, requestId = "") {
    const reviewer = iam.actor().kind === "reviewer";
    const legacyRequests = !reviewer && view === "role-approval";
    const next = reviewer ? "role-approval" : legacyRequests ? requestsView : known(view) ? view : "files";
    if (next !== activeView) requests.close();
    activeView = next;
    if (next === "users" || next === "roles") requestsView = next;
    const entry = views[next] || legacyViews[next];
    const navKey = Object.hasOwn(views, next) ? next : "interface";
    actorSelect.value = iam.actor().id;
    showApprovalSetting();
    const title = entry.title;
    document.body.classList.toggle("admin-responsive-view", ["users", "roles", "role-approval", "transfer", "registrations", "registration-organizations"].includes(next));
    document.title = `${title} · 后台系统 · 百舸数智平台`;
    frame.title = title;
    let src = entry.src;
    if (requestId && ["role-approval", "registrations", "registration-organizations"].includes(next)) src += `&request=${encodeURIComponent(requestId)}`;
    if (next === "category") src += `&actor=${encodeURIComponent(iam.actor().id)}&kind=${encodeURIComponent(iam.actor().kind)}&by=${encodeURIComponent(iam.actor().name)}`;
    if (next === "transfer") {
      const environment = new URLSearchParams(location.search).get("environment");
      if (environment === "internal" || environment === "external") src += `&environment=${environment}`;
    }
    if (["users", "roles"].includes(next) && new URLSearchParams(location.search).get("environment") === "internal") {
      src += "&environment=internal";
    }
    if (frame.getAttribute("src") !== src) frame.src = src;
    buttons.forEach((button) => {
      const active = button.dataset.adminView === navKey;
      const label = button.querySelector(".nav-label").textContent;
      button.setAttribute("aria-label", label);
      button.title = label;
      button.hidden = reviewer ? button.dataset.adminView !== "role-approval" : button.dataset.adminView === "role-approval";
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    nav.querySelectorAll(".nav-section-label").forEach(label => {
      label.hidden = reviewer && label.textContent.trim() !== "权限";
    });
    if (legacyRequests) history.replaceState(null, "", `#${next}`);
    else if (updateHistory && location.hash !== `#${next}`) history.pushState(null, "", `#${next}`);
    if (legacyRequests) requests.open(requestId, next === "roles" ? "role" : "user");
  }

  actorSelect.replaceChildren(...iam.actors.map(actor => new Option(actor.name, actor.id)));
  actorSelect.addEventListener("change", () => {
    iam.setActor(actorSelect.value);
    render(iam.actor().kind === "reviewer" ? "role-approval" : requestsView, true);
  });
  approvalSwitch?.addEventListener("change", async () => {
    approvalSwitch.disabled = true;
    try {
      await iam.setRoleApprovalEnabled(approvalSwitch.checked);
      showApprovalSetting();
    } catch (error) {
      showApprovalSetting();
      approvalStatus.textContent = error.message;
    } finally {
      approvalSwitch.disabled = false;
    }
  });
  iam.subscribe?.(showApprovalSetting);

  nav.addEventListener("click", (event) => {
    const button = event.target.closest("[data-admin-view]");
    if (!button) return;
    render(button.dataset.adminView, true);
    button.focus();
  });

  window.addEventListener("hashchange", renderFromHash);
  window.addEventListener("message", (event) => {
    const message = event.data;
    if (event.source !== frame.contentWindow || !message || typeof message !== "object") return;
    if (message.type === "baige:transfer-environment") {
      if (activeView !== "transfer" || !["internal", "external"].includes(message.environment)) return;
      const url = new URL(location.href);
      url.searchParams.set("environment", message.environment);
      location.assign(url.href);
      return;
    }
    if (message.type === "baige:iam-request" && typeof message.requestId === "string"
      && (activeView === "users" || activeView === "roles")) {
      requests.open(message.requestId, activeView === "roles" ? "role" : "user");
      return;
    }
    if (message.type !== "baige:navigate") return;
    if (message.id === "home" || message.id === "home-settings") {
      location.href = `./index.html${message.id === "home" ? "#home" : "#home"}`;
    }
  });

  renderFromHash();
})();
