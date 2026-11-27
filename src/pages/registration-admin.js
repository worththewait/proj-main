(() => {
  "use strict";

  const store = window.BaigeRegistration;
  const iam = window.BaigeIamStore;
  const { escapeHtml: escape, icon, hydrate } = window.BaigeUI;
  const $ = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const organizationView = query.get("view") === "organizations";
  const returnId = query.get("request") || "";
  const review = $("registrationReview");
  const create = $("registrationCreate");
  const DRAFT_KEY = "baige.registration.admin-draft.v1";
  const STATUS = { pending: "待审核", approved: "已开通", rejected: "资料有误" };
  let activeId = "";
  let selectedOrganization = "";
  let status = "pending";
  let keyword = "";
  let creatingDepartment = false;
  let busy = false;
  let createBusy = false;
  let rejecting = false;
  let draft = null;
  let rejectionReason = "";
  let opener = null;
  const normalize = value => String(value || "").trim().normalize("NFKC").toLocaleLowerCase();
  const requests = () => store.list().slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const getRequest = id => store.list().find(item => item.id === id);
  const route = (view, id = "") => `../admin.html#${view}${id ? `?request=${encodeURIComponent(id)}` : ""}`;
  const pager = window.BaigeAdminPagination.create($("registrationPager"), renderRequests);
  const departmentPager = window.BaigeAdminPagination.create($("departmentPager"), renderOrganizations);

  if (!store || iam?.actor().kind !== "admin") {
    $("registrationPage").innerHTML = '<section class="registration-panel"><div class="registration-section-head"><h2>请使用管理员身份查看</h2></div></section>';
    return;
  }

  function dateLabel(value) {
    const date = new Date(value);
    return value ? `<time datetime="${escape(value)}">${escape(Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false }))}</time>` : "—";
  }

  function badge(value) {
    return `<span class="registration-status" data-state="${escape(value)}">${escape(STATUS[value] || value)}</span>`;
  }

  function smsLabel(item) {
    if (item.status !== "approved") return "—";
    return { queued: "发送中（演示）", sent: "已发送（演示）", failed: "发送失败（演示）" }[item.smsStatus] || "未发送（演示）";
  }

  function notify(message, success = false) {
    $("registrationNotice").textContent = message;
    $("registrationNotice").hidden = !message;
    $("registrationNotice").dataset.state = success ? "success" : "error";
  }

  function renderRequests() {
    const all = requests();
    const filtered = all.filter(item => (!status || item.status === status)
      && (!keyword || [item.email, item.phone, item.organizationName, item.departmentName].some(value => normalize(value).includes(keyword))));
    $("registrationPendingCount").textContent = all.filter(item => item.status === "pending").length;
    document.querySelectorAll("[data-registration-status]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.registrationStatus === status));
    });
    $("registrationRows").innerHTML = pager.slice(filtered).map(item => `<tr>
      <td>${escape(item.email)}</td><td>${escape(item.phone)}</td>
      <td>${escape(item.organizationName)}<small>${escape(item.departmentName)}</small></td>
      <td>${dateLabel(item.createdAt)}</td><td>${badge(item.status)}</td><td><small>${smsLabel(item)}</small></td>
      <td><button type="button" class="registration-action" data-registration-review="${escape(item.id)}">${item.status === "pending" ? "确认开通" : "查看"}</button></td>
    </tr>`).join("") || '<tr><td colspan="7" class="registration-empty">暂无符合条件的注册申请</td></tr>';
    $("registrationSummary").textContent = `共 ${filtered.length} 条申请`;
  }

  function readDraft(id) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "{}");
      return saved[id] || {};
    } catch { return {}; }
  }

  function saveDraft() {
    if (!activeId || !draft || getRequest(activeId)?.status !== "pending") return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "{}");
      saved[activeId] = { nickname: draft.nickname, organizationId: draft.organizationId, departmentId: draft.departmentId };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(saved));
    } catch { /* Current form remains usable if browser storage is unavailable. */ }
  }

  function clearDraft(id) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "{}");
      delete saved[id];
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(saved));
    } catch { /* The request status still prevents reopening a completed draft. */ }
  }

  function assignmentFor(item, saved = {}) {
    const organizations = store.organizations();
    const organization = organizations.find(org => org.id === (saved.organizationId || item.organizationId))
      || organizations.find(org => normalize(org.name) === normalize(item.organizationName));
    const department = organization?.departments.find(dept => dept.id === (saved.departmentId || item.departmentId))
      || organization?.departments.find(dept => normalize(dept.name) === normalize(item.departmentName));
    return {
      nickname: saved.nickname || item.nickname || item.email,
      organizationId: organization?.id || "",
      departmentId: department?.id || "",
    };
  }

  function syncDraft() {
    if (!draft) return;
    draft.nickname = $("registrationNickname")?.value.trim() ?? draft.nickname;
    draft.organizationId = $("registrationOrganization")?.value ?? draft.organizationId;
    draft.departmentId = $("registrationDepartment")?.value ?? draft.departmentId;
    rejectionReason = $("registrationRejectReason")?.value ?? rejectionReason;
    saveDraft();
  }

  function mailto(item) {
    const subject = "百舸平台注册资料需补充";
    const body = `您好，您的百舸平台注册资料需要补充或更正。\n\n${item.reason || ""}\n\n请更正资料后重新提交注册申请。`;
    return `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  function renderReview() {
    const item = getRequest(activeId);
    if (!item) { review.close(); return; }
    const pending = item.status === "pending";
    const organizations = store.organizations();
    const organization = organizations.find(org => org.id === draft.organizationId);
    const department = organization?.departments.find(dept => dept.id === draft.departmentId);
    const role = store.defaultRole();
    $("registrationReviewTitle").textContent = pending ? "确认注册信息" : "注册申请详情";
    $("registrationReviewSubtitle").textContent = STATUS[item.status];
    const information = [
      ["注册邮箱", escape(item.email)], ["手机号码", escape(item.phone)],
      ["填写的企业", escape(item.organizationName)], ["填写的部门", escape(item.departmentName)],
      ["提交时间", dateLabel(item.createdAt)],
    ];
    if (item.reviewedAt) information.push(["处理时间", dateLabel(item.reviewedAt)]);
    $("registrationReviewBody").innerHTML = `<div class="registration-review-grid">
      <section class="registration-submitted"><h3>申请人提交的信息</h3><dl class="registration-information">${information.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl></section>
      <section class="registration-assignment"><h3>${pending ? "开通信息" : "处理结果"}</h3>
        ${pending ? `
          <label class="registration-field"><span>用户昵称</span><input class="iam-input" id="registrationNickname" maxlength="40" placeholder="留空时使用申请邮箱" value="${escape(draft.nickname)}" /></label>
          <label class="registration-field"><span>归属企业 <em aria-label="必填">*</em></span><select class="iam-input" id="registrationOrganization"><option value="">请选择企业</option>${organizations.map(org => `<option value="${escape(org.id)}"${org.id === draft.organizationId ? " selected" : ""}>${escape(org.name)}</option>`).join("")}</select></label>
          <label class="registration-field"><span>归属部门 <em aria-label="必填">*</em></span><select class="iam-input" id="registrationDepartment"${organization ? "" : " disabled"}><option value="">请选择部门</option>${(organization?.departments || []).map(dept => `<option value="${escape(dept.id)}"${dept.id === draft.departmentId ? " selected" : ""}>${escape(dept.name)}</option>`).join("")}</select></label>
          ${!organization || !department ? `<div class="registration-missing">${!organization ? "该组织不存在，请先添加组织，再确认开通" : "请选择部门；如部门尚未创建，请先添加。"}<br><a href="${route("registration-organizations", item.id)}" target="_top" data-registration-organization-link>去添加组织</a></div>` : ""}
          <div class="registration-field"><span>默认角色</span><div class="registration-role">${escape(role?.name || "默认角色未配置")}</div></div>
          <p class="registration-hint">确认后创建账号，并授予上述默认角色。</p>
          ${!role ? '<p class="registration-feedback">默认角色不可用，请先联系平台管理员配置。</p>' : ""}
          ${rejecting ? `<label class="registration-field"><span>资料有误原因 <em aria-label="必填">*</em></span><textarea class="iam-input" id="registrationRejectReason" maxlength="400" placeholder="请说明需要申请人更正的信息">${escape(rejectionReason)}</textarea></label><a class="iam-btn" href="${mailto({ ...item, reason: rejectionReason })}" data-registration-reject-mail>邮件联系申请人</a><p class="registration-mail-hint">点击后打开本机邮件应用，由管理员手动发送。</p>` : ""}
        ` : `<dl class="registration-information">
          <div><dt>状态</dt><dd>${badge(item.status)}</dd></div>
          ${item.status === "approved" ? `<div><dt>用户昵称</dt><dd>${escape(item.nickname || "—")}</dd></div><div><dt>企业 / 部门</dt><dd>${escape(organization?.name || item.organizationName)} / ${escape(department?.name || item.departmentName)}</dd></div><div><dt>默认角色</dt><dd>${escape(role?.name || "—")}</dd></div>` : `<div><dt>资料有误原因</dt><dd>${escape(item.reason || "—")}</dd></div>`}
        </dl>`}
      </section>
    </div>
    ${item.status === "approved" ? `<section class="registration-notification"><h3>开通短信通知</h3><p>${smsLabel(item)}${item.smsAttempts ? ` · 已尝试 ${Number(item.smsAttempts) || 0} 次` : ""}</p><p>短信为原型演示，实际短信通道待接入。</p>${item.smsStatus === "failed" || item.smsStatus === "queued" || !item.smsStatus ? '<button type="button" class="iam-btn" data-registration-retry>重试短信（演示）</button>' : ""}</section>` : ""}
    ${item.status === "rejected" ? `<section class="registration-notification"><h3>联系申请人</h3><p>请通过邮件说明资料问题，申请人可更正后重新提交。</p><a class="iam-btn" href="${mailto(item)}">邮件联系申请人</a><p>点击后打开本机邮件应用，由管理员手动发送。</p></section>` : ""}`;
    $("registrationReviewActions").innerHTML = pending
      ? (rejecting
        ? '<button class="iam-btn" type="button" data-registration-cancel-reject>返回</button><button class="iam-btn is-primary" type="button" data-registration-reject>标记资料有误</button>'
        : `<button class="iam-btn" type="button" data-registration-close>取消</button><button class="iam-btn" type="button" data-registration-ask-reject>资料有误</button><button class="iam-btn is-primary" type="button" data-registration-approve${!organization || !department || !role ? " disabled" : ""}>确认开通</button>`)
      : '<button class="iam-btn" type="button" data-registration-close>关闭</button>';
    setBusy(busy);
  }

  function setBusy(value) {
    busy = value;
    review.setAttribute("aria-busy", String(value));
    review.querySelectorAll("button, input, select, textarea").forEach(input => {
      if (value) {
        input.dataset.preBusyDisabled = String(input.disabled);
        input.disabled = true;
      } else if (input.hasAttribute("data-pre-busy-disabled")) {
        input.disabled = input.dataset.preBusyDisabled === "true";
        delete input.dataset.preBusyDisabled;
      }
    });
  }

  function feedback(message, success = false) {
    $("registrationFeedback").textContent = message;
    $("registrationFeedback").hidden = !message;
    $("registrationFeedback").dataset.state = success ? "success" : "error";
  }

  function openReview(id) {
    const item = getRequest(id);
    if (!item) { notify("注册申请不存在，请刷新后重试。"); return; }
    opener = document.activeElement;
    activeId = id;
    rejecting = false;
    rejectionReason = "";
    draft = assignmentFor(item, item.status === "pending" ? readDraft(id) : {});
    feedback("");
    renderReview();
    if (!review.open) review.showModal();
    $("registrationReviewBody").scrollTop = 0;
  }

  async function reviewAction(action) {
    if (busy) return;
    syncDraft();
    const id = activeId;
    if (action === "reject" && !rejectionReason.trim()) {
      feedback("请填写资料有误原因。");
      $("registrationRejectReason").focus();
      return;
    }
    feedback("");
    setBusy(true);
    try {
      if (action === "approve") await store.approve(id, { ...draft });
      else if (action === "reject") await store.reject(id, rejectionReason.trim());
      else await store.retrySms(id);
      if (action !== "retry") clearDraft(id);
      draft = assignmentFor(getRequest(id));
      rejecting = false;
      renderRequests();
      feedback(action === "approve" ? "账号已开通。请查看下方短信通知状态。" : action === "reject" ? "已标记资料有误，可通过邮件联系申请人。" : "短信通知状态已更新。", true);
    } catch (error) {
      feedback(error.message || "操作未完成，请重试。");
    } finally {
      setBusy(false);
      const current = getRequest(id);
      if (current && current.status !== "pending") draft = assignmentFor(current);
      if (review.open && activeId === id) renderReview();
    }
  }

  function renderOrganizations() {
    const organizations = store.organizations();
    const target = returnId ? getRequest(returnId) : null;
    if (!organizations.some(org => org.id === selectedOrganization)) {
      selectedOrganization = organizations.find(org => normalize(org.name) === normalize(target?.organizationName))?.id || organizations[0]?.id || "";
    }
    const search = normalize($("organizationSearch").value);
    $("organizationList").innerHTML = organizations.filter(org => !search || normalize(org.name).includes(search)).map(org =>
      `<button type="button" data-registration-organization="${escape(org.id)}" aria-pressed="${org.id === selectedOrganization}"><span>${escape(org.name)}</span><small>${org.departments.length} 个部门</small></button>`).join("")
      || '<p class="registration-context">暂无匹配的企业</p>';
    const current = organizations.find(org => org.id === selectedOrganization);
    $("departmentOrganization").textContent = current?.name || "先新增或选择企业";
    $("registrationAddDepartment").disabled = !current;
    const departments = current?.departments || [];
    $("departmentRows").innerHTML = departmentPager.slice(departments).map(dept => `<tr><td>${escape(dept.name)}</td><td>${escape(current.name)}</td></tr>`).join("")
      || '<tr><td colspan="2" class="registration-empty">暂无部门，可点击「新增部门」添加</td></tr>';
    $("departmentSummary").textContent = `共 ${departments.length} 个部门`;
    $("registrationReturn").hidden = !returnId;
    $("registrationReturn").href = route("registrations", returnId);
    $("organizationContext").hidden = !target;
    $("organizationContext").textContent = target ? `申请人填写的归属为「${target.organizationName} / ${target.departmentName}」。添加完成后返回原申请确认开通。` : "";
  }

  function openCreate(department) {
    creatingDepartment = department;
    const target = returnId ? getRequest(returnId) : null;
    $("registrationCreateTitle").textContent = department ? "新增部门" : "新增企业";
    $("registrationCreateLabel").textContent = department ? "部门名称" : "企业名称";
    $("registrationCreateName").value = (department ? target?.departmentName : target?.organizationName) || "";
    $("registrationCreateName").maxLength = department ? 30 : 40;
    $("registrationCreateFeedback").hidden = true;
    create.showModal();
    $("registrationCreateName").focus();
  }

  $("registrationFilters").addEventListener("submit", event => {
    event.preventDefault();
    keyword = normalize($("registrationSearch").value);
    pager.reset();
    renderRequests();
  });
  $("registrationFilters").addEventListener("reset", () => { keyword = ""; pager.reset(); queueMicrotask(renderRequests); });
  document.querySelectorAll("[data-registration-status]").forEach(button => button.addEventListener("click", () => {
    status = button.dataset.registrationStatus;
    pager.reset();
    renderRequests();
  }));
  $("registrationRows").addEventListener("click", event => {
    const button = event.target.closest("[data-registration-review]");
    if (button) openReview(button.dataset.registrationReview);
  });
  review.addEventListener("input", syncDraft);
  review.addEventListener("change", event => {
    if (event.target.id !== "registrationOrganization") return;
    syncDraft();
    const organization = store.organizations().find(org => org.id === draft.organizationId);
    draft.departmentId = organization?.departments.find(dept => normalize(dept.name) === normalize(getRequest(activeId)?.departmentName))?.id || "";
    saveDraft();
    renderReview();
    $("registrationOrganization").focus();
  });
  review.addEventListener("click", event => {
    if (busy) { event.preventDefault(); return; }
    const mail = event.target.closest("[data-registration-reject-mail]");
    if (mail) {
      syncDraft();
      if (!rejectionReason.trim()) {
        event.preventDefault();
        feedback("请先填写资料有误原因。");
        $("registrationRejectReason").focus();
      } else mail.href = mailto({ ...getRequest(activeId), reason: rejectionReason.trim() });
      return;
    }
    if (event.target.closest("[data-registration-organization-link]")) { syncDraft(); return; }
    if (event.target.closest("[data-registration-close]")) { syncDraft(); review.close(); }
    else if (event.target.closest("[data-registration-ask-reject], [data-registration-cancel-reject]")) {
      syncDraft();
      rejecting = !rejecting;
      feedback("");
      renderReview();
      if (rejecting) $("registrationRejectReason").focus();
    } else if (event.target.closest("[data-registration-approve]")) reviewAction("approve");
    else if (event.target.closest("[data-registration-reject]")) reviewAction("reject");
    else if (event.target.closest("[data-registration-retry]")) reviewAction("retry");
  });
  review.addEventListener("cancel", event => { if (busy) event.preventDefault(); else syncDraft(); });
  review.addEventListener("close", () => { if (!review.open) { activeId = ""; draft = null; opener?.isConnected && opener.focus(); } });
  $("organizationList").addEventListener("click", event => {
    const button = event.target.closest("[data-registration-organization]");
    if (!button) return;
    selectedOrganization = button.dataset.registrationOrganization;
    departmentPager.reset();
    renderOrganizations();
    [...$("organizationList").querySelectorAll("button")].find(item => item.dataset.registrationOrganization === selectedOrganization)?.focus();
  });
  $("organizationSearch").addEventListener("input", renderOrganizations);
  $("registrationAddOrganization").addEventListener("click", () => openCreate(false));
  $("registrationAddDepartment").addEventListener("click", () => openCreate(true));
  create.addEventListener("click", event => { if (!createBusy && event.target.closest("[data-registration-close]")) create.close(); });
  create.addEventListener("cancel", event => { if (createBusy) event.preventDefault(); });
  $("registrationCreateForm").addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("registrationCreateName").value.trim();
    if (!name || createBusy) return;
    const organizationId = selectedOrganization;
    createBusy = true;
    create.setAttribute("aria-busy", "true");
    create.querySelectorAll("button, input").forEach(input => { input.disabled = true; });
    try {
      const added = creatingDepartment ? await store.addDepartment(organizationId, name) : await store.addOrganization(name);
      if (!creatingDepartment) selectedOrganization = added.id;
      departmentPager.reset();
      renderOrganizations();
      create.close();
      notify(creatingDepartment ? "部门已添加。" : "企业已添加，可继续添加部门。", true);
    } catch (error) {
      $("registrationCreateFeedback").textContent = error.message || "添加未完成，请重试。";
      $("registrationCreateFeedback").hidden = false;
    } finally {
      createBusy = false;
      create.removeAttribute("aria-busy");
      create.querySelectorAll("button, input").forEach(input => { input.disabled = false; });
    }
  });
  store.subscribe(() => {
    renderRequests();
    if (organizationView) renderOrganizations();
    if (review.open && !busy) {
      syncDraft();
      const item = getRequest(activeId);
      if (item && item.status !== "pending") { draft = assignmentFor(item); clearDraft(activeId); }
      renderReview();
    }
  });
  $("registrationTitle").textContent = organizationView ? "组织管理" : "注册申请";
  document.title = `${$("registrationTitle").textContent} · 百舸后台`;
  $("registrationRequests").hidden = organizationView;
  $("registrationOrganizations").hidden = !organizationView;
  renderRequests();
  if (organizationView) renderOrganizations();
  else if (returnId) openReview(returnId);
  hydrate();
})();
