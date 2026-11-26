(() => {
  "use strict";

  const { escapeHtml, icon } = window.BaigeUI;
  const storageKey = "baige-data-transfer-history-v1";
  const taskStates = {
    running: ["处理中", "running"],
    complete: ["已完成", "good"],
    partial: ["部分完成", "warning"],
    failed: ["失败", "blocked"],
    interrupted: ["已中断", "blocked"]
  };
  const fileStates = {
    success: ["成功", "good"],
    skipped: ["跳过", "neutral"],
    failed: ["失败", "blocked"],
    queued: ["未处理", "neutral"]
  };
  const sourceKindLabels = {
    department: "部门知识库",
    enterprise: "企业知识库",
    personal: "个人知识库",
    library: "百舸文库"
  };
  const kindOrder = Object.keys(sourceKindLabels);
  const kindRank = (kind) => {
    const index = kindOrder.indexOf(kind);
    return index === -1 ? kindOrder.length : index;
  };
  const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  });

  function loadSavedRecords() {
    try {
      const records = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(records)) {
        return records.filter((record) => record?.id != null && ["export", "import"].includes(record.kind)
          && Object.hasOwn(taskStates, record.state) && Array.isArray(record.files)
          && record.files.every((file) => file && Object.hasOwn(fileStates, file.state)));
      }
    } catch {
      // The record list can still operate while browser storage is unavailable.
    }
    return [];
  }

  function formatDate(value) {
    const date = value == null ? null : new Date(value);
    return date && Number.isFinite(date.getTime()) ? dateFormatter.format(date) : "—";
  }

  function fileCounts(files) {
    const counts = { success: 0, skipped: 0, failed: 0, queued: 0 };
    for (const file of files) {
      if (Object.hasOwn(counts, file.state)) counts[file.state] += 1;
    }
    return counts;
  }

  function statusChip(label, tone) {
    return `<span class="transfer-history-status is-${tone}">${escapeHtml(label)}</span>`;
  }

  function renderStatus(record) {
    const [label, tone] = taskStates[record.state] || taskStates.interrupted;
    return statusChip(record.state === "running" ? (record.phase || (record.kind === "import" ? "导入中" : "导出中")) : label, tone);
  }

  const taskType = (record) => record.kind === "import" ? "导入" : "导出";

  function renderProgress(record) {
    const total = Math.max(Number(record.total) || 0, 0);
    const processed = Math.min(Math.max(Number(record.processed) || 0, 0), total);
    const percent = total > 0 ? Math.floor(processed * 100 / total) : 0;
    const uploading = record.phase === "上传中";
    const unknownLabel = record.phase === "排队中" ? "等待处理" : record.kind === "export" ? "正在准备文档" : "正在识别文档数量";
    return `<div class="transfer-history-progress">
      <progress max="100" ${uploading ? `value="${record.uploadPercent || 0}"` : record.totalKnown === false ? "" : `value="${Math.min(99, percent)}"`} aria-label="${taskType(record)}进度"></progress>
      <span>${uploading ? `${record.uploadPercent || 0}%` : record.totalKnown === false ? unknownLabel : `${processed} / ${total} 份`}</span>
    </div>`;
  }

  function renderOutcome(record) {
    if (record.state === "running") return renderProgress(record);
    if (record.error && !record.files.length) return `<span class="transfer-history-error">${escapeHtml(record.error)}</span>`;
    const { success, skipped, failed, queued } = fileCounts(record.files);
    const successLabel = record.kind === "export" ? "已打包" : "成功";
    return `<span class="transfer-history-outcome">${record.error ? escapeHtml(record.error) + " · " : ""}${successLabel} ${success} · 跳过 ${skipped} · 失败 ${failed}${queued ? ` · 未处理 ${queued}` : ""}</span>`;
  }

  function groupSummary(files, kind) {
    const { success, skipped, failed, queued } = fileCounts(files);
    return [
      `${files.length} 份`,
      success && `${kind === "export" ? "已打包" : "成功"} ${success}`,
      skipped && `跳过 ${skipped}`,
      failed && `失败 ${failed}`,
      queued && `未处理 ${queued}`,
    ].filter(Boolean).join(" · ");
  }

  function groupToggleRow({ className, kindGroup = "", ownerGroup = "", toggleId, label, summary, folder = false, colspan }) {
    return `<tr class="${className}"${kindGroup ? ` data-kind-group="${kindGroup}"` : ""}${ownerGroup ? ` data-owner-group="${ownerGroup}"` : ""}>
      <th colspan="${colspan}">
        <button class="transfer-history-group-toggle" type="button" data-group-toggle="${toggleId}" aria-expanded="false">
          ${icon("chevron")}${folder ? icon("folder") : ""}<span>${escapeHtml(label)}</span><small>${summary}</small>
        </button>
      </th>
    </tr>`;
  }

  function renderFile(file, kind, kindGroup = "", ownerGroup = "", destinationGroup = "") {
    const [label, tone] = fileStates[file.state] || fileStates.queued;
    return `<tr class="transfer-history-file"${kindGroup ? ` data-kind-group="${kindGroup}"` : ""}${ownerGroup ? ` data-owner-group="${ownerGroup}"` : ""}${destinationGroup ? ` data-dest-group="${destinationGroup}"` : ""}>
      <td data-label="文件名称"><strong>${escapeHtml(file.name)}</strong>${file.kind === "library" && file.accessMode ? `<small>初始权限：${file.accessMode === "public" ? "全部公开" : "有限公开"}</small>` : ""}</td>
      <td data-label="处理结果">${statusChip(kind === "export" && file.state === "success" ? "已打包" : label, tone)}
        ${file.reason ? `<small class="transfer-history-file-reason">${escapeHtml(file.reason)}</small>` : ""}</td>
    </tr>`;
  }

  function grantMatchesDestination(person, destination) {
    if (person.targetKey) return person.targetKey === destination.key;
    const sourceLibrary = String(person.source || "").split(" / ").at(-1);
    return Boolean(sourceLibrary) && sourceLibrary === destination.name;
  }

  function renderImportedFiles(files, grants = {}) {
    const restoredGrants = Array.isArray(grants.restored) ? grants.restored : [];
    const kinds = new Map();
    for (const file of files) {
      const kind = Object.hasOwn(sourceKindLabels, file.kind) ? file.kind : "";
      if (!kinds.has(kind)) kinds.set(kind, { owners: new Map() });
      const { owners } = kinds.get(kind);
      const targetName = file.targetName || file.target;
      const ownerName = file.targetOwner || file.sourceOwner || "归属未记录";
      const ownerKey = JSON.stringify([kind, file.targetOwnerKey || file.sourceOwnerKey || ownerName]);
      if (!owners.has(ownerKey)) owners.set(ownerKey, { name: ownerName, destinations: new Map() });
      const { destinations } = owners.get(ownerKey);
      // 百舸文库的目标就是管理部门本身，不再按文件拆出同名目标库分组。
      const targetKey = file.kind === "library" ? "" : (file.targetKey || file.sourceKey || targetName || "");
      if (!destinations.has(targetKey)) {
        destinations.set(targetKey, { key: targetKey, name: targetKey ? (targetName || file.sourceName) : "", files: [] });
      }
      destinations.get(targetKey).files.push(file);
    }

    let kindIndex = 0;
    return [...kinds.entries()].sort(([left], [right]) => kindRank(left) - kindRank(right)).map(([kind, { owners }]) => {
      const kindId = `kind-${kindIndex++}`;
      const kindFiles = [...owners.values()].flatMap(({ destinations }) => [...destinations.values()].flatMap(({ files }) => files));
      let ownerIndex = 0;
      const ownerRows = [...owners.values()].map(({ name, destinations }) => {
        const ownerId = `${kindId}-owner-${ownerIndex++}`;
        const ownerFiles = [...destinations.values()].flatMap(({ files }) => files);
        const destinationRows = [...destinations.values()].map((destination, index) => {
          const destinationId = `${ownerId}-destination-${index}`;
          const restored = restoredGrants.filter((person) => grantMatchesDestination(person, destination));
          const summary = [
            groupSummary(destination.files, "import"),
            restored.length && `授权恢复 ${restored.length} 人`,
          ].filter(Boolean).join(" · ");
          return `${destination.name ? groupToggleRow({
            className: "transfer-history-destination", kindGroup: kindId, ownerGroup: ownerId, toggleId: destinationId,
            label: destination.name, summary, folder: true, colspan: 2,
          }) : ""}
          ${destination.files.map((file) => renderFile(file, "import", kindId, ownerId, destination.name ? destinationId : "")).join("")}`;
        }).join("");
        return `${groupToggleRow({
          className: "transfer-history-owner", kindGroup: kindId, toggleId: ownerId, label: name,
          summary: groupSummary(ownerFiles, "import"), colspan: 2,
        })}${destinationRows}`;
      }).join("");
      return `${groupToggleRow({
        className: "transfer-history-kind", toggleId: kindId, label: sourceKindLabels[kind] || "来源未记录",
        summary: groupSummary(kindFiles, "import"), colspan: 2,
      })}${ownerRows}`;
    }).join("");
  }

  function exportSource(file) {
    const [legacyType, legacyOwner, ...legacyNameParts] = String(file.source || "").split(" / ");
    const legacyKind = Object.keys(sourceKindLabels).find((kind) => sourceKindLabels[kind] === legacyType);
    const kind = Object.hasOwn(sourceKindLabels, file.kind) ? file.kind : legacyKind;
    if (!kind) return { owner: file.source || "来源未记录", kind: "", name: "" };

    const owner = file.sourceOwner || (legacyKind === kind ? legacyOwner : "");
    const name = kind === "library" ? "" : file.sourceName || (legacyKind === kind ? legacyNameParts.join(" / ") : file.source);
    return { owner, kind, name };
  }

  function renderExportedFiles(files) {
    const kinds = new Map();
    for (const file of files) {
      const { owner, kind, name } = exportSource(file);
      if (!kinds.has(kind)) kinds.set(kind, { owners: new Map() });
      const { owners } = kinds.get(kind);
      const ownerKey = JSON.stringify([kind, file.sourceOwnerKey || owner]);
      if (!owners.has(ownerKey)) owners.set(ownerKey, { owner, libraries: new Map() });
      const { libraries } = owners.get(ownerKey);
      const sourceKey = name ? file.sourceKey || name : "";
      if (!libraries.has(sourceKey)) libraries.set(sourceKey, { name, files: [] });
      libraries.get(sourceKey).files.push(file);
    }

    let kindIndex = 0;
    return [...kinds.entries()].sort(([left], [right]) => kindRank(left) - kindRank(right)).map(([kind, { owners }]) => {
      const kindId = `kind-${kindIndex++}`;
      const kindFiles = [...owners.values()].flatMap(({ libraries }) => [...libraries.values()].flatMap(({ files }) => files));
      let ownerIndex = 0;
      const ownerRows = [...owners.values()].map(({ owner, libraries }) => {
        const ownerId = `${kindId}-owner-${ownerIndex++}`;
        const ownerFiles = [...libraries.values()].flatMap(({ files }) => files);
        const libraryRows = [...libraries.values()].map((library, index) => {
          const libraryId = `${ownerId}-library-${index}`;
          return `${library.name ? groupToggleRow({
            className: "transfer-history-destination", kindGroup: kindId, ownerGroup: ownerId, toggleId: libraryId,
            label: library.name, summary: groupSummary(library.files, "export"), folder: true, colspan: 2,
          }) : ""}
          ${library.files.map((file) => renderFile(file, "export", kindId, ownerId, library.name ? libraryId : "")).join("")}`;
        }).join("");
        return `${groupToggleRow({
          className: "transfer-history-owner", kindGroup: kindId, toggleId: ownerId, label: owner || "归属未记录",
          summary: groupSummary(ownerFiles, "export"), colspan: 2,
        })}${libraryRows}`;
      }).join("");
      return `${groupToggleRow({
        className: "transfer-history-kind", toggleId: kindId, label: sourceKindLabels[kind] || "来源未记录",
        summary: groupSummary(kindFiles, "export"), colspan: 2,
      })}${ownerRows}`;
    }).join("");
  }

  function mount({ onDownload, onManifest, kind = "" }) {
    const root = document.getElementById("transferHistory");
    const recordsById = new Map(loadSavedRecords().map((record) => [String(record.id), record]));
    const activeIds = new Set();
    // Every unfinished record loaded into a new page stays viewable with the completed file outcomes.
    for (const record of recordsById.values()) {
      if (record.state === "running" && !(record.engineVersion === 1 && typeof record.inputText === "string")) record.state = "interrupted";
    }

    root.innerHTML = `<section class="transfer-history-panel" aria-labelledby="transferHistoryTitle">
      <header class="transfer-history-header">
        <h2 id="transferHistoryTitle">${kind === "import" ? "导入记录" : kind === "export" ? "导出记录" : "导入导出记录"}</h2>
      </header>
      <div class="transfer-history-toolbar">
        <div class="transfer-history-filters" role="group" aria-label="筛选摆渡记录">
          <select class="iam-input" id="transferHistoryKind" aria-label="筛选任务类型">
            <option value="">全部类型</option><option value="import">导入</option><option value="export">导出</option>
          </select>
          <select class="iam-input" id="transferHistoryState" aria-label="筛选任务状态">
            <option value="">全部状态</option>
            ${Object.entries(taskStates).map(([state, [label]]) => `<option value="${state}">${label}</option>`).join("")}
          </select>
        </div>
        <label class="transfer-history-search">${icon("search")}
          <input class="iam-input" type="search" id="transferHistorySearch" placeholder="搜索摆渡包或任务编号" aria-label="搜索摆渡包或任务编号" />
        </label>
      </div>
      <p class="transfer-history-storage" id="transferHistoryStorage" role="status" hidden></p>
      <div class="transfer-history-table-wrap">
        <table class="transfer-history-table" role="table">
          <thead><tr>
            <th scope="col">摆渡包</th><th scope="col">提交人</th><th scope="col">开始时间</th>
            <th scope="col">状态</th><th scope="col">文件处理情况</th><th scope="col">操作</th>
          </tr></thead>
          <tbody id="transferHistoryRows"></tbody>
        </table>
      </div>
      <footer class="transfer-history-footer" id="transferHistorySummary" role="status"></footer>
    </section>
    <dialog id="transferHistoryDialog" class="iam-dialog transfer-history-dialog" aria-labelledby="transferHistoryDetailTitle">
      <header class="iam-dialog-head">
        <h2 id="transferHistoryDetailTitle">摆渡任务详情</h2>
        <button type="button" class="iam-dialog-close" id="transferHistoryClose" aria-label="关闭详情">${icon("close")}</button>
      </header>
      <div class="iam-dialog-body">
        <div id="transferHistoryMeta"></div>
        <div class="transfer-history-detail-heading">
          <h3 id="transferHistoryFilesTitle">文件清单</h3>
          <div class="transfer-history-file-actions">
            <select class="iam-input" id="transferHistoryFileState" aria-label="筛选文件处理结果"></select>
            <button class="transfer-history-link" type="button" id="transferHistoryExpandAll">全部展开</button>
          </div>
        </div>
        <div class="transfer-history-table-wrap">
          <table class="transfer-history-table transfer-history-file-table" id="transferHistoryFileTable" role="table">
            <thead><tr><th scope="col">文件名称</th><th scope="col">处理结果</th></tr></thead>
            <tbody id="transferHistoryFileRows"></tbody>
          </table>
        </div>
      </div>
      <footer class="iam-dialog-foot">
        <button class="iam-btn" type="button" data-history-close>关闭</button>
        <button class="iam-btn" type="button" id="transferHistoryManifest" hidden>${icon("download")} 下载文件清单</button>
        <button class="iam-btn is-primary" type="button" id="transferHistoryDownload" hidden>${icon("download")} 下载摆渡包</button>
      </footer>
    </dialog>`;

    const get = (id) => root.querySelector(`#${id}`);
    const queryInput = get("transferHistorySearch");
    const kindInput = get("transferHistoryKind");
    kindInput.hidden = Boolean(kind);
    kindInput.value = kind;
    const stateInput = get("transferHistoryState");
    const rows = get("transferHistoryRows");
    const detail = get("transferHistoryDialog");
    const fileFilter = get("transferHistoryFileState");
    const expandAll = get("transferHistoryExpandAll");
    const manifest = get("transferHistoryManifest");
    const download = get("transferHistoryDownload");
    const expandedGroups = new Set();
    let openId = null;

    function records() {
      return [...recordsById.values()].filter((record) => !kind || record.kind === kind).sort((left, right) => new Date(right.startedAt) - new Date(left.startedAt));
    }

    function groupToggleIds() {
      return [...get("transferHistoryFileRows").querySelectorAll("[data-group-toggle]")]
        .map((button) => button.dataset.groupToggle);
    }

    function applyGroupVisibility() {
      for (const row of get("transferHistoryFileRows").querySelectorAll("tr[data-kind-group]")) {
        const kindOpen = expandedGroups.has(row.dataset.kindGroup);
        const ownerOpen = !row.dataset.ownerGroup || expandedGroups.has(row.dataset.ownerGroup);
        const destinationOpen = !row.dataset.destGroup || expandedGroups.has(row.dataset.destGroup);
        row.hidden = !(kindOpen && ownerOpen && destinationOpen);
      }
      for (const button of get("transferHistoryFileRows").querySelectorAll("[data-group-toggle]")) {
        button.setAttribute("aria-expanded", String(expandedGroups.has(button.dataset.groupToggle)));
      }
    }

    function syncExpandAll() {
      const ids = groupToggleIds();
      expandAll.hidden = ids.length === 0;
      expandAll.textContent = ids.length && ids.every((id) => expandedGroups.has(id)) ? "全部收起" : "全部展开";
    }

    function renderFileRows(record, { expandGroups = false } = {}) {
      const filter = fileFilter.value;
      const files = record.files.filter((file) => !filter || filter === file.state);
      const body = get("transferHistoryFileRows");
      const isExport = record.kind === "export";
      body.innerHTML = files.length ? (isExport ? renderExportedFiles(files) : renderImportedFiles(files, {
        restored: record.restoredPeople || [],
      }))
        : `<tr><td colspan="2" class="transfer-history-empty">没有符合条件的文件。</td></tr>`;
      if (expandGroups) for (const id of groupToggleIds()) expandedGroups.add(id);
      applyGroupVisibility();
      syncExpandAll();
    }

    function renderDetail(record) {
      const counts = fileCounts(record.files);
      const newLibraries = Array.isArray(record.newLibrariesDetails) ? record.newLibrariesDetails : [];
      const summary = record.kind === "import" && record.newLibraries
        ? `新建库 ${Number(record.newLibraries)} 个`
        : "";
      get("transferHistoryMeta").innerHTML = `<div class="transfer-history-detail-title">
        ${icon("file")} <strong>${escapeHtml(record.name)}</strong> ${renderStatus(record)}
      </div>
      <dl class="transfer-history-meta">
        <div><dt>任务编号</dt><dd>${escapeHtml(record.id)}</dd></div>
        <div><dt>任务类型</dt><dd>${taskType(record)}</dd></div>
        <div><dt>开始时间</dt><dd>${formatDate(record.startedAt)}</dd></div>
        <div><dt>完成时间</dt><dd>${formatDate(record.finishedAt)}</dd></div>
      </dl>
      <div class="transfer-history-detail-summary">
        ${renderOutcome(record)}${summary ? `<span>${summary}</span>` : ""}
        ${record.state === "running" && record.phase ? `<span>${escapeHtml(record.phase)}</span>` : ""}
        ${record.state === "running" && record.currentFile ? `<span>${escapeHtml(record.currentFile)}</span>` : ""}
        ${record.state === "interrupted" ? "<span>上次离开页面时任务尚未完成。</span>" : ""}
        ${record.packageUnavailable && !record.package ? "<span>此记录保留了文件清单。如需下载摆渡包，请重新导出。</span>" : ""}
      </div>
      ${newLibraries.length ? `<details class="transfer-history-new-libraries">
        <summary>新建知识库（${newLibraries.length} 个）</summary>
        <ul>${newLibraries.map((library) => `<li>${escapeHtml([library.owner, library.name].filter(Boolean).join(" / "))}</li>`).join("")}</ul>
      </details>` : ""}`;
      const filter = fileFilter.value;
      fileFilter.innerHTML = `<option value="">全部文件（${record.files.length}）</option>${Object.entries(fileStates)
        .filter(([value]) => value !== "queued")
        .map(([value, [label]]) => (
          `<option value="${value}">${record.kind === "export" && value === "success" ? "已打包" : label}（${counts[value]}）</option>`
        )).join("")}`;
      fileFilter.value = filter;
      const isExport = record.kind === "export";
      get("transferHistoryFilesTitle").textContent = isExport ? "按来源查看导出文件" : "按内网去向查看文件";
      manifest.hidden = !isExport || !record.files.length || typeof onManifest !== "function";
      download.hidden = record.kind !== "export" || !record.package || typeof onDownload !== "function";
      renderFileRows(record);
    }

    function render() {
      const all = records();
      const query = queryInput.value.trim().toLowerCase();
      const filtered = all.filter((record) => {
        const matchesQuery = `${record.name} ${record.id}`.toLowerCase().includes(query);
        return matchesQuery && (!kindInput.value || record.kind === kindInput.value) &&
          (!stateInput.value || record.state === stateInput.value);
      });
      const activeDetailButton = document.activeElement?.dataset.historyDetail;
      rows.innerHTML = filtered.length ? filtered.map((record) => `<tr>
        <td><div class="transfer-history-file-copy">${icon("file")}<div>
          <strong title="${escapeHtml(record.name)}">${escapeHtml(record.name)}</strong><small>${escapeHtml(record.id)}</small>
        </div></div></td>
        <td data-label="提交人">${escapeHtml(record.submittedBy || "—")}</td>
        <td data-label="开始时间" class="transfer-history-date">${formatDate(record.startedAt)}</td>
        <td data-label="状态">${renderStatus(record)}</td>
        <td data-label="文件处理情况">${renderOutcome(record)}</td>
        <td><div class="transfer-history-actions">${record.kind === "export" && record.state !== "running" && record.package && onDownload ? `<button class="transfer-history-link" type="button" data-history-download="${escapeHtml(record.id)}">下载摆渡包</button> ` : ""}<button class="transfer-history-link" type="button" data-history-detail="${escapeHtml(record.id)}">${record.state === "running" ? "查看进度" : "查看详情"}</button></div></td>
      </tr>`).join("") : `<tr><td colspan="6" class="transfer-history-empty">${all.length
        ? "没有符合筛选条件的摆渡记录。"
        : "<strong>暂无摆渡记录</strong><small>完成一次导出或开始导入后，可在此查看文件清单与处理结果。</small>"}</td></tr>`;
      if (activeDetailButton) {
        [...rows.querySelectorAll("[data-history-detail]")].find((button) => button.dataset.historyDetail === activeDetailButton)?.focus();
      }
      get("transferHistorySummary").textContent = filtered.length === all.length
        ? `共 ${all.length} 条记录`
        : `显示 ${filtered.length} 条，共 ${all.length} 条记录`;
      if (detail.open && recordsById.has(openId)) renderDetail(recordsById.get(openId));
    }

    function persist(record) {
      const storageNotice = get("transferHistoryStorage");
      const saved = new Map(loadSavedRecords().map((item) => [String(item.id), item]));
      const id = String(record.id);
      saved.set(id, record);
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved.values()]));
        storageNotice.hidden = true;
      } catch {
        if (record.package) {
          const { package: bundle, ...metadata } = record;
          saved.set(id, { ...metadata, packageUnavailable: true });
          try {
            localStorage.setItem(storageKey, JSON.stringify([...saved.values()]));
            record.packageUnavailable = true;
            storageNotice.hidden = true;
            return;
          } catch {
            // If saving just the manifest also fails, keep the current session usable.
          }
        }
        storageNotice.textContent = "当前浏览器无法保存新记录，本次会话仍可查看。";
        storageNotice.hidden = false;
      }
    }

    function upsert(record) {
      const id = String(record.id);
      const next = { ...recordsById.get(id), ...record, updatedAt: new Date().toISOString() };
      recordsById.set(id, next);
      if (next.state === "running") activeIds.add(id);
      else activeIds.delete(id);
      persist(next);
      render();
    }

    queryInput.addEventListener("input", render);
    kindInput.addEventListener("change", render);
    stateInput.addEventListener("change", render);
    rows.addEventListener("click", (event) => {
      const button = event.target.closest("[data-history-detail]");
      const downloadButton = event.target.closest("[data-history-download]");
      if (downloadButton) {
        const task = recordsById.get(downloadButton.dataset.historyDownload);
        if (task?.package && onDownload) onDownload(task.package, task.name);
        return;
      }
      if (!button) return;
      const record = recordsById.get(button.dataset.historyDetail);
      if (!record) return;
      openId = String(record.id);
      expandedGroups.clear();
      fileFilter.value = "";
      renderDetail(record);
      detail.showModal();
      get("transferHistoryClose").focus();
    });
    fileFilter.addEventListener("change", () => {
      const record = recordsById.get(openId);
      if (record) renderFileRows(record, { expandGroups: true });
    });
    expandAll.addEventListener("click", () => {
      const ids = groupToggleIds();
      const allOpen = ids.length > 0 && ids.every((id) => expandedGroups.has(id));
      for (const id of ids) {
        if (allOpen) expandedGroups.delete(id);
        else expandedGroups.add(id);
      }
      applyGroupVisibility();
      syncExpandAll();
    });
    get("transferHistoryFileRows").addEventListener("click", (event) => {
      const button = event.target.closest("[data-group-toggle]");
      if (!button) return;
      const id = button.dataset.groupToggle;
      if (!expandedGroups.delete(id)) expandedGroups.add(id);
      applyGroupVisibility();
      syncExpandAll();
    });
    download.addEventListener("click", () => {
      const record = recordsById.get(openId);
      if (record?.package) onDownload(record.package, record.name);
    });
    manifest.addEventListener("click", () => {
      const record = recordsById.get(openId);
      if (!manifest.hidden && record) onManifest(record);
    });
    get("transferHistoryClose").addEventListener("click", () => detail.close());
    detail.querySelector("[data-history-close]").addEventListener("click", () => detail.close());
    detail.addEventListener("close", () => {
      const trigger = [...rows.querySelectorAll("[data-history-detail]")].find((button) => button.dataset.historyDetail === openId);
      (trigger || queryInput).focus();
      openId = null;
    });
    window.addEventListener("pagehide", (event) => {
      if (event.persisted) return;
      for (const id of activeIds) {
        const record = recordsById.get(id);
        if (record?.state === "running" && !record.inputText) persist({ ...record, state: "interrupted" });
      }
    });

    function refresh() {
      for (const record of loadSavedRecords()) {
        const id = String(record.id);
        const current = recordsById.get(id);
        // Keep the session copy when persistence failed or only the manifest could be saved.
        if (!current || (record.updatedAt || "") > (current.updatedAt || "")) recordsById.set(id, record);
      }
      render();
    }
    window.addEventListener("storage", (event) => {
      if (event.key === storageKey) refresh();
    });
    render();
    return { add: upsert, update: upsert, records, render, refresh };
  }

  window.BaigeTransferHistory = { mount };
})();
