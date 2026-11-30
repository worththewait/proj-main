/* 行业与部门知识库共用的描述限制和编辑框。 */
(() => {
  "use strict";

  const MAX_LENGTH = 1000;
  const LIMIT_MESSAGE = `知识库描述最多 ${MAX_LENGTH} 字`;

  function normalize(value) {
    const description = String(value ?? "");
    if (description.length > MAX_LENGTH) throw new Error(LIMIT_MESSAGE);
    return description.trim();
  }

  function bindField(field, count, onSync) {
    field.maxLength = MAX_LENGTH;
    const nativeSizing = window.CSS?.supports("field-sizing", "content");

    function fitField() {
      if (nativeSizing || !field.getClientRects().length) return;
      field.style.height = "auto";
      const borderHeight = field.offsetHeight - field.clientHeight;
      field.style.height = `${field.scrollHeight + borderHeight}px`;
    }

    function sync() {
      const length = field.value.length;
      count.textContent = `${length} / ${MAX_LENGTH}`;
      count.classList.toggle("is-over-limit", length > MAX_LENGTH);
      if (length > MAX_LENGTH) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
      fitField();
      onSync?.(length);
    }

    field.addEventListener("input", sync);
    if (!nativeSizing) window.addEventListener("resize", fitField);
    sync();
    return sync;
  }

  window.BaigeKnowledgeDescriptionLimit = Object.freeze({ MAX_LENGTH, LIMIT_MESSAGE, normalize, bindField });
})();
