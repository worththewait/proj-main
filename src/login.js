/* 登录 / 注册页：页签切换、图片验证码、短信验证码倒计时、表单校验与演示登录。 */
(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const toastEl = $("#lgToast");
  const REMEMBER_KEY = "baige.login.remember";
  const { protocol, hostname } = window.location;
  const localAdminLogin = protocol === "file:" ||
    (["http:", "https:"].includes(protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(hostname));

  const state = {
    mode: "email",
    captcha: { text: "", answer: "" },
    loginCode: "",
    regCode: "",
    loginCodePhone: "",
    regCodePhone: "",
    timers: { login: 0, reg: 0 },
  };

  let toastTimer = 0;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }

  const EMAIL_RE = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
  const PHONE_RE = /^1[3-9]\d{9}$/;

  function setError(key, message) {
    const node = document.querySelector(`[data-error="${key}"]`);
    if (node) node.textContent = message || "";
  }

  function clearErrors() {
    document.querySelectorAll(".lg-error").forEach((node) => { node.textContent = ""; });
  }

  /* ---------- 图片验证码 ---------- */

  function renderCaptcha() {
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 1 + Math.floor(Math.random() * 9);
    const usePlus = Math.random() > 0.45;
    const value = usePlus ? a + b : Math.max(a, b) - Math.min(a, b);
    const text = usePlus ? `${a}+${b}=` : `${Math.max(a, b)}-${Math.min(a, b)}=`;
    state.captcha = { text, answer: String(value) };

    const chars = text.split("").map((char, index) => {
      const x = 10 + index * 24;
      const rotate = (Math.random() * 26 - 13).toFixed(1);
      const color = ["#245bff", "#3d5a9e", "#1b3f9c", "#4a6bbd"][index % 4];
      return `<text x="${x}" y="27" font-family="Georgia, 'Times New Roman', serif" font-size="20" font-weight="700" fill="${color}" transform="rotate(${rotate} ${x + 8} 22)">${char}</text>`;
    }).join("");

    const noise = Array.from({ length: 3 }).map((_, index) => {
      const y1 = 8 + Math.random() * 24;
      const y2 = 8 + Math.random() * 24;
      return `<path d="M4 ${y1.toFixed(1)} L${104 - index * 4} ${y2.toFixed(1)}" stroke="rgba(90,125,205,.5)" stroke-width="1"/>`;
    }).join("");

    const dots = Array.from({ length: 14 }).map(() => `<circle cx="${(Math.random() * 104 + 4).toFixed(1)}" cy="${(Math.random() * 32 + 4).toFixed(1)}" r="1" fill="rgba(90,125,205,.45)"/>`).join("");

    $("#lgCaptchaArt").innerHTML = `<svg viewBox="0 0 112 40" width="112" height="40" aria-hidden="true">
      <rect width="112" height="40" fill="#f7f9fe"/>${noise}${dots}${chars}</svg>`;
  }

  /* ---------- 登录方式切换 ---------- */

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".lg-tab").forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-mode-only]").forEach((field) => {
      field.hidden = field.dataset.modeOnly !== mode;
    });
    clearErrors();
  }

  /* ---------- 短信验证码 ---------- */

  function sendCode(kind) {
    const isLogin = kind === "login";
    const phoneInput = isLogin ? $("#lgPhone") : $("#lgRegPhone");
    const phone = phoneInput.value.trim();
    if (!PHONE_RE.test(phone)) {
      setError(isLogin ? "phone" : "regPhone", "请输入正确的 11 位手机号");
      phoneInput.focus();
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (isLogin) { state.loginCode = code; state.loginCodePhone = phone; }
    else { state.regCode = code; state.regCodePhone = phone; }
    toast(`演示验证码：${code}（短信通道未接入）`);

    const button = isLogin ? $("#lgSendLoginCode") : $("#lgSendRegCode");
    let left = 60;
    button.disabled = true;
    button.textContent = `${left}s 后重发`;
    clearInterval(state.timers[kind]);
    state.timers[kind] = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.timers[kind]);
        button.disabled = false;
        button.textContent = "获取验证码";
        return;
      }
      button.textContent = `${left}s 后重发`;
    }, 1000);
  }

  function invalidatePhoneCode(kind, phone) {
    const isLogin = kind === "login";
    const bound = isLogin ? state.loginCodePhone : state.regCodePhone;
    if (!bound || bound === phone) return;
    if (isLogin) { state.loginCode = ""; state.loginCodePhone = ""; $("#lgPhoneCode").value = ""; }
    else { state.regCode = ""; state.regCodePhone = ""; $("#lgRegCode").value = ""; }
    clearInterval(state.timers[kind]);
    const button = isLogin ? $("#lgSendLoginCode") : $("#lgSendRegCode");
    button.disabled = false;
    button.textContent = "获取验证码";
  }

  /* ---------- 视图切换 ---------- */

  function showView(view) {
    const isRegister = view === "register";
    $("#lgLoginView").hidden = isRegister;
    $("#lgRegisterView").hidden = !isRegister;
    clearErrors();
    if (isRegister) {
      history.replaceState(null, "", "#register");
      $("#lgRegEmail").focus();
    } else {
      history.replaceState(null, "", "#login");
    }
  }

  /* ---------- 登录 ---------- */

  async function submitLogin(event) {
    event.preventDefault();
    clearErrors();
    let ok = true;

    if (state.mode === "email") {
      const email = $("#lgEmail").value.trim();
      const password = $("#lgPassword").value;
      const captcha = $("#lgCaptcha").value.trim();
      const demoAdmin = localAdminLogin && email === "admin";
      if (!email) { setError("email", localAdminLogin ? "请输入邮箱或管理员账号" : "请输入邮箱"); ok = false; }
      else if (!demoAdmin && !EMAIL_RE.test(email)) { setError("email", "邮箱格式不正确"); ok = false; }
      if (!password) { setError("password", "请输入密码"); ok = false; }
      else if (demoAdmin && password !== "admin") { setError("password", "管理员密码不正确"); ok = false; }
      else if (!demoAdmin && password.length < 6) { setError("password", "密码至少 6 位"); ok = false; }
      if (!captcha) { setError("captcha", "请输入图片验证码"); ok = false; }
      else if (captcha !== state.captcha.answer) { setError("captcha", "验证码不正确，请重新输入"); renderCaptcha(); ok = false; }
      if (!ok) return;

      if (demoAdmin) {
        const iam = window.BaigeIamStore;
        if (!iam) { toast("管理员入口暂不可用，请刷新后重试"); return; }
        iam.setActor("iam-admin");
        try { window.sessionStorage.removeItem("baige.iam.client-account"); }
        catch { /* 本地预览可能限制会话存储。 */ }
        window.location.href = "./admin.html#registrations";
        return;
      }
      await finishLogin({ mode: "email", email, password });
      return;
    }

    const phone = $("#lgPhone").value.trim();
    const code = $("#lgPhoneCode").value.trim();
    if (!PHONE_RE.test(phone)) { setError("phone", "请输入正确的 11 位手机号"); ok = false; }
    if (!code) { setError("phoneCode", "请输入验证码"); ok = false; }
    else if (!state.loginCode) { setError("phoneCode", "请先获取验证码"); ok = false; }
    else if (code !== state.loginCode || phone !== state.loginCodePhone) { setError("phoneCode", "验证码与手机号不匹配，请重新获取"); ok = false; }
    if (!ok) return;
    await finishLogin({ mode: "phone", phone });
  }

  async function finishLogin(credentials) {
    const button = $("#lgLoginBtn");
    button.disabled = true;
    button.textContent = "登录中…";
    try {
      if (!window.BaigeRegistration) throw new Error("注册服务暂不可用，请稍后重试");
      const result = await window.BaigeRegistration.login(credentials);
      if (!result?.userId) throw new Error("未找到注册账号，请先提交注册申请");
      if (credentials.mode === "email") {
        if ($("#lgRemember").checked) localStorage.setItem(REMEMBER_KEY, credentials.email);
        else localStorage.removeItem(REMEMBER_KEY);
      } else {
        state.loginCode = "";
        state.loginCodePhone = "";
      }
      window.location.href = `./index.html?iam-account=${encodeURIComponent(result.userId)}`;
    } catch (error) {
      toast(error.message || "登录失败，请稍后重试");
    } finally {
      button.disabled = false;
      button.textContent = "登录";
    }
  }

  /* ---------- 注册 ---------- */

  function passwordStrength(password) {
    if (password.length < 8 || password.length > 20) return false;
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9\s]/].filter((re) => re.test(password)).length;
    return kinds >= 3;
  }

  async function submitRegister(event) {
    event.preventDefault();
    clearErrors();
    const email = $("#lgRegEmail").value.trim();
    const password = $("#lgRegPassword").value;
    const phone = $("#lgRegPhone").value.trim();
    const code = $("#lgRegCode").value.trim();
    const org = $("#lgRegOrg").value.trim();
    const dept = $("#lgRegDept").value.trim();
    let ok = true;

    /* 校验顺序与表单从上到下一一对应：邮箱 → 密码 → 手机号 → 验证码 → 企业 → 部门 → 协议。 */
    if (!email) { setError("regEmail", "请输入邮箱"); ok = false; }
    else if (!EMAIL_RE.test(email)) { setError("regEmail", "邮箱格式不正确"); ok = false; }

    if (!passwordStrength(password)) {
      setError("regPassword", "密码需 8–20 位，且包含大小写字母、数字、特殊字符中的至少 3 种");
      ok = false;
    }

    if (!PHONE_RE.test(phone)) { setError("regPhone", "请输入正确的 11 位手机号"); ok = false; }

    if (!code) { setError("regCode", "请输入验证码"); ok = false; }
    else if (!state.regCode) { setError("regCode", "请先获取验证码"); ok = false; }
    else if (code !== state.regCode || phone !== state.regCodePhone) { setError("regCode", "验证码与手机号不匹配，请重新获取"); ok = false; }

    if (!org) { setError("regOrg", "请输入企业名称"); ok = false; }
    else if (org.length < 2) { setError("regOrg", "企业名称至少 2 个字"); ok = false; }
    if (!dept) { setError("regDept", "请输入部门名称"); ok = false; }
    else if (dept.length < 2) { setError("regDept", "部门名称至少 2 个字"); ok = false; }

    if (!$("#lgAgree").checked) { setError("agree", "请先阅读并同意用户协议和隐私政策"); ok = false; }

    if (!ok) return;

    const button = $("#lgRegisterBtn");
    button.disabled = true;
    button.textContent = "提交中…";
    try {
      if (!window.BaigeRegistration) throw new Error("注册服务暂不可用，请稍后重试");
      await window.BaigeRegistration.submit({ email, password, phone, organizationName: org, departmentName: dept });
      state.regCode = "";
      state.regCodePhone = "";
      $("#lgRegCode").value = "";
      $("#lgRegPassword").value = "";
      $("#lgEmail").value = email;
      $("#lgPassword").value = "";
      $("#lgAgree").checked = false;
      showView("login");
      setMode("email");
      $("#lgLoginNotice").textContent = "申请已提交，审核通过后将短信通知你。当前为本地原型，暂不发送短信。";
      $("#lgLoginNotice").hidden = false;
      toast("申请已提交，审核通过后将短信通知你");
    } catch (error) {
      toast(error.message || "提交失败，请稍后重试");
    } finally {
      button.disabled = false;
      button.textContent = "注册";
    }
  }

  /* ---------- 事件 ---------- */

  document.querySelectorAll(".lg-tab").forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  $("#lgCaptchaBtn").addEventListener("click", () => renderCaptcha());
  $("#lgSendLoginCode").addEventListener("click", () => sendCode("login"));
  $("#lgSendRegCode").addEventListener("click", () => sendCode("reg"));

  $("#lgEye").addEventListener("click", () => {
    const input = $("#lgPassword");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("#lgEye").setAttribute("aria-label", show ? "隐藏密码" : "显示密码");
    $("#lgEye").title = show ? "隐藏密码" : "显示密码";
  });

  $("#lgForgot").addEventListener("click", () => toast("演示原型：请联系平台管理员重置密码"));
  $("#lgToRegister").addEventListener("click", () => showView("register"));
  $("#lgToLogin").addEventListener("click", () => showView("login"));

  $("#lgAgree").addEventListener("change", () => setError("agree", ""));
  document.querySelectorAll("[data-doc]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      toast(link.dataset.doc === "terms" ? "演示原型：用户协议内容待接入" : "演示原型：隐私政策内容待接入");
    });
  });

  $("#lgLoginForm").addEventListener("submit", submitLogin);
  $("#lgRegisterForm").addEventListener("submit", submitRegister);

  document.querySelectorAll(".lg-input input").forEach((input) => {
    input.addEventListener("input", () => {
      const field = input.closest(".lg-field");
      field?.querySelectorAll(".lg-error").forEach((node) => { node.textContent = ""; });
    });
  });

  $("#lgPhone").addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 11);
    invalidatePhoneCode("login", event.target.value);
  });
  $("#lgRegPhone").addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 11);
    invalidatePhoneCode("reg", event.target.value);
  });
  $("#lgPhoneCode").addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
  });
  $("#lgRegCode").addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
  });

  /* ---------- 初始化 ---------- */

  if (localAdminLogin) {
    $("#lgEmailLabel").textContent = "邮箱或管理员账号";
    $("#lgEmail").placeholder = "请输入邮箱或管理员账号";
  }
  const remembered = localStorage.getItem(REMEMBER_KEY);
  if (remembered) {
    $("#lgEmail").value = remembered;
    $("#lgRemember").checked = true;
  }

  renderCaptcha();
  setMode("email");
  if (window.location.hash === "#register") showView("register");

  window.BaigeLoginPage = Object.freeze({ state, setMode, showView, renderCaptcha, passwordStrength });
})();
