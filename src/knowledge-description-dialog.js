/* 行业和部门知识库共用的智能描述弹窗。 */
(() => {
  "use strict";

  const { icon } = window.BaigeUI;
  const { generate } = window.BaigeKnowledgeDescriptionDraft;
  const { MAX_LENGTH, LIMIT_MESSAGE, bindField } = window.BaigeKnowledgeDescriptionLimit;
  const sparkle = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3l1.8 4.7L16.5 9.5l-4.7 1.8L10 16l-1.8-4.7L3.5 9.5l4.7-1.8L10 3ZM18 13v6m-3-3h6"/></svg>';

  function mount(list, store, { render, toast }) {
    const dialog = document.createElement("dialog");
    dialog.id = "knowledgeDescriptionDialog";
    dialog.className = "ki-description-dialog";
    dialog.setAttribute("aria-labelledby", "knowledgeDescriptionTitle");
    dialog.setAttribute("aria-describedby", "knowledgeDescriptionPurpose");
    dialog.innerHTML = `
      <form class="ki-description-form">
        <header class="ki-description-head">
          <div class="ki-description-heading">
            <h2 id="knowledgeDescriptionTitle">AI 智能描述</h2>
            <p id="knowledgeDescriptionPurpose">概括本库的主题和资料范围，帮助多知识库问答快速选库，提高回答准确性。</p>
          </div>
          <button class="ki-close" type="button" data-close-description aria-label="关闭" autofocus>${icon("close")}</button>
        </header>
        <div class="ki-description-layout" role="region" aria-label="知识库描述" tabindex="0">
          <section class="ki-description-source" aria-labelledby="knowledgeDescriptionOriginalLabel">
            <div class="ki-description-row">
              <h3 id="knowledgeDescriptionOriginalLabel">原描述</h3>
              <span data-description-name></span>
            </div>
            <p class="ki-description-original" id="knowledgeDescriptionOriginal"></p>
          </section>
          <div class="ki-description-editor">
            <div class="ki-description-row">
              <label for="knowledgeDescriptionDraft">生成描述</label>
              <button class="ki-description-retry" type="button" data-regenerate-description>${icon("refresh")}重新生成</button>
            </div>
            <textarea class="ki-input ki-description-text" id="knowledgeDescriptionDraft" rows="5" aria-describedby="knowledgeDescriptionPurpose knowledgeDescriptionStatus knowledgeDescriptionCount"></textarea>
            <div class="ki-description-meta">
              <span id="knowledgeDescriptionStatus" role="status"></span>
              <span class="ki-description-count" id="knowledgeDescriptionCount" data-description-count></span>
            </div>
          </div>
        </div>
        <footer class="ki-description-foot">
          <button class="secondary-button" type="button" data-close-description>取消</button>
          <button class="primary-button" type="submit" data-adopt-description>采纳</button>
        </footer>
      </form>`;
    document.body.append(dialog);

    const layout = dialog.querySelector(".ki-description-layout");
    const original = dialog.querySelector("#knowledgeDescriptionOriginal");
    const draft = dialog.querySelector("#knowledgeDescriptionDraft");
    const status = dialog.querySelector("#knowledgeDescriptionStatus");
    const count = dialog.querySelector("[data-description-count]");
    const retry = dialog.querySelector("[data-regenerate-description]");
    const adopt = dialog.querySelector("[data-adopt-description]");
    let current = null;
    let attempt = 0;
    let timer = null;

    const syncDraft = bindField(draft, count, length => {
      adopt.disabled = timer !== null || !draft.value.trim() || length > MAX_LENGTH;
      if (length <= MAX_LENGTH && status.textContent === LIMIT_MESSAGE) feedback("");
    });

    function feedback(message, error = false) {
      status.textContent = message;
      status.classList.toggle("is-error", error);
    }

    function generateDraft() {
      if (timer !== null) return;
      const item = current;
      const version = attempt++;
      retry.disabled = true;
      draft.readOnly = true;
      draft.setAttribute("aria-busy", "true");
      feedback("正在生成描述…");
      timer = window.setTimeout(() => {
        timer = null;
        if (!dialog.open || item !== current) return;
        try {
          draft.value = generate(item, version);
          feedback("本地模拟生成");
        } catch {
          feedback("生成失败，可重试或手动编辑", true);
        }
        draft.removeAttribute("aria-busy");
        draft.readOnly = false;
        retry.disabled = false;
        syncDraft();
      }, 450);
      syncDraft();
    }

    retry.addEventListener("click", generateDraft);
    dialog.querySelectorAll("[data-close-description]").forEach(button => button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      window.clearTimeout(timer);
      timer = null;
      const id = current?.id;
      current = null;
      const trigger = [...list.querySelectorAll("[data-ai-description]")].find(button => button.dataset.aiDescription === id);
      trigger?.focus({ preventScroll: true });
    });
    dialog.querySelector("form").addEventListener("submit", event => {
      event.preventDefault();
      if (!current || timer !== null) return;
      if (draft.value.length > MAX_LENGTH) {
        syncDraft();
        feedback(LIMIT_MESSAGE, true);
        return;
      }
      const desc = draft.value.trim();
      if (!desc) return;
      const id = current.id;
      const live = store.find(id);
      if (!live || (live.desc || "") !== (current.desc || "")) {
        feedback("原描述已变更，请关闭后重新打开", true);
        return;
      }
      if (!store.update(id, { desc }) || store.find(id)?.desc !== desc) {
        feedback("未能保存描述，请重试", true);
        return;
      }
      dialog.close();
      render();
      toast("已采纳新描述");
    });

    return function open(id) {
      if (dialog.open) return;
      const item = store.find(id);
      if (!item) return;
      // A dialog can be reopened before the previously queued close event runs.
      window.clearTimeout(timer);
      timer = null;
      current = item;
      attempt = 0;
      const name = dialog.querySelector("[data-description-name]");
      name.textContent = item.name;
      name.title = item.name;
      original.textContent = item.desc || "暂无原描述";
      draft.value = "";
      dialog.showModal();
      layout.scrollTop = 0;
      generateDraft();
    };
  }

  window.BaigeKnowledgeDescriptionDialog = Object.freeze({ mount, sparkle });
})();
