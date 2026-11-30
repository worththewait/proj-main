/* 行业与部门知识库后台共用的卡片和操作菜单。 */
(() => {
  "use strict";

  const { escapeHtml, icon } = window.BaigeUI;
  const clock = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  const dots = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>';

  function card(item, menuId, hasQa = false) {
    const id = escapeHtml(item.id);
    const name = escapeHtml(item.name);
    const desc = escapeHtml(item.desc || "");
    const customIcon = item.icon && item.icon !== "folder";
    return `<article class="ki-card" data-id="${id}">
      <div class="ki-card-top">
        <span class="ki-icon${customIcon ? ` kd-tone-${escapeHtml(item.tone || "blue")}` : ""}" aria-hidden="true">${customIcon
          ? icon(item.icon)
          : '<img src="../assets/knowledge-folder.svg" alt="" width="34" height="34">'}</span>
        <div class="ki-copy">
          <h3 class="ki-name" title="${name}">${name}</h3>
          ${desc ? `<p class="ki-desc" title="${desc}">${desc}</p>` : ""}
        </div>
        <button class="ki-trash" type="button" data-del="${id}" aria-label="删除${name}" title="删除">${icon("trash")}</button>
      </div>
      <div class="ki-meta"><b>${escapeHtml(item.owner)}</b><span>${Number(item.count) || 0} 篇文档</span>${item.enabled === false ? '<span class="ki-state">已停用</span>' : ""}</div>
      <div class="ki-foot-row">
        <span class="ki-time">${clock}${escapeHtml(item.updatedAt)}</span>
        <div class="ki-card-actions">
          ${hasQa ? `<button class="kd-qa" type="button" data-qa="${id}">问答权限</button>` : ""}
          <button class="ki-ai-description" type="button" data-ai-description="${id}" aria-haspopup="dialog" aria-controls="knowledgeDescriptionDialog">${window.BaigeKnowledgeDescriptionDialog.sparkle}AI 智能描述</button>
          <button class="ki-more" type="button" data-more="${id}" aria-label="${name}的更多操作" aria-haspopup="menu" aria-expanded="false" aria-controls="${menuId}">${dots}</button>
        </div>
      </div>
    </article>`;
  }

  function bind(list, menu, store, { edit, remove, render, toast }) {
    const openDescription = window.BaigeKnowledgeDescriptionDialog.mount(list, store, { render, toast });
    const options = [...menu.querySelectorAll("[data-menu]")];
    const toggle = menu.querySelector('[data-menu="toggle"]');
    let trigger = null;

    function close(restoreFocus = false) {
      const button = trigger;
      if (!button) return;
      trigger = null;
      menu.hidden = true;
      button.setAttribute("aria-expanded", "false");
      if (restoreFocus) button.focus({ preventScroll: true });
    }

    function open(button, last = false) {
      const item = store.find(button.dataset.more);
      if (!item) return;
      close();
      trigger = button;
      trigger.setAttribute("aria-expanded", "true");
      toggle.textContent = item.enabled === false ? "启用" : "停用";
      menu.hidden = false;
      const rect = trigger.getBoundingClientRect();
      const { offsetHeight, offsetWidth } = menu;
      const below = rect.bottom + 4;
      menu.style.left = `${Math.max(8, Math.min(rect.right - offsetWidth, window.innerWidth - offsetWidth - 8))}px`;
      menu.style.top = `${below + offsetHeight <= window.innerHeight - 8 ? below : Math.max(8, rect.top - offsetHeight - 4)}px`;
      options[last ? options.length - 1 : 0].focus({ preventScroll: true });
    }

    function focusMore(id) {
      const button = [...list.querySelectorAll("[data-more]")].find(entry => entry.dataset.more === id);
      if (!button || !button.getClientRects().length) return false;
      button.focus({ preventScroll: true });
      return true;
    }

    list.addEventListener("click", (event) => {
      const description = event.target.closest("[data-ai-description]");
      if (description) {
        close();
        openDescription(description.dataset.aiDescription);
        return;
      }
      const button = event.target.closest("[data-more]");
      if (button) {
        if (button === trigger) close(true);
        else open(button);
      }
      const deletion = event.target.closest("[data-del]");
      if (deletion) {
        close();
        remove(deletion.dataset.del);
      }
    });
    list.addEventListener("keydown", (event) => {
      const button = event.target.closest("[data-more]");
      if (!button || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault();
      open(button, event.key === "ArrowUp");
    });
    menu.addEventListener("click", (event) => {
      const action = event.target.closest("[data-menu]")?.dataset.menu;
      if (!action || !trigger) return;
      const id = trigger.dataset.more;
      close(true);
      if (action === "edit") {
        edit(id);
        return;
      }
      const item = store.find(id);
      if (!item) return;
      const enabled = item.enabled === false;
      store.update(id, { enabled });
      render();
      focusMore(id);
      toast(enabled ? "知识库已启用" : "知识库已停用");
    });
    menu.addEventListener("keydown", (event) => {
      const index = options.indexOf(document.activeElement);
      switch (event.key) {
        case "Escape":
          event.preventDefault();
          event.stopPropagation();
          close(true);
          return;
        case "Tab":
          close(true);
          return;
        case "ArrowDown":
        case "ArrowUp":
          event.preventDefault();
          options[(index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length].focus();
          return;
      }
    });
    document.addEventListener("click", (event) => {
      if (trigger && !menu.contains(event.target) && !trigger.contains(event.target)) close();
    });
    window.addEventListener("resize", () => close());
    window.addEventListener("scroll", () => close(), true);

    return { close, focusMore };
  }

  window.BaigeKnowledgeAdminCards = Object.freeze({ card, bind });
})();
