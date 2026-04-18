(function () {
  const input = document.getElementById("url");
  const errorEl = document.getElementById("error");
  const btnGen = document.getElementById("btn-generate");
  const btnDl = document.getElementById("btn-download");
  const canvas = document.getElementById("qr");
  const placeholder = document.getElementById("placeholder");
  const saveDialog = document.getElementById("save-dialog");
  const saveDialogForm = document.getElementById("save-dialog-form");
  const saveFilenameInput = document.getElementById("save-filename");
  const saveDialogCancel = document.getElementById("save-dialog-cancel");
  const themeLight = document.getElementById("theme-light");
  const themeDark = document.getElementById("theme-dark");

  const QR_SIZE = 256;
  const root = document.documentElement;

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function syncThemeControls() {
    var t = currentTheme();
    themeLight.setAttribute("aria-pressed", t === "light" ? "true" : "false");
    themeDark.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
  }

  function setTheme(theme) {
    var next = theme === "dark" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    syncThemeControls();
    try {
      localStorage.setItem("rcqr-theme", next);
    } catch (e) {}
  }

  themeLight.addEventListener("click", function () {
    setTheme("light");
  });
  themeDark.addEventListener("click", function () {
    setTheme("dark");
  });
  syncThemeControls();

  function showError(msg) {
    if (msg) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    } else {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  function normalizeUrl(raw) {
    const t = raw.trim();
    if (!t) return { ok: false, error: "URL을 입력해 주세요." };
    try {
      const withProto =
        /^https?:\/\//i.test(t) ? t : "https://" + t.replace(/^\/+/, "");
      const u = new URL(withProto);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return { ok: false, error: "http 또는 https 주소만 사용할 수 있습니다." };
      }
      return { ok: true, href: u.href };
    } catch {
      return { ok: false, error: "올바른 URL 형식이 아닙니다." };
    }
  }

  function setReady(hasQr) {
    btnDl.disabled = !hasQr;
    placeholder.hidden = hasQr;
    canvas.hidden = !hasQr;
  }

  function sanitizeFileName(name) {
    const t = String(name || "")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, " ")
      .replace(/\.+$/g, "");
    return t || "qrcode";
  }

  function suggestedPngNameFromInput() {
    const parsed = normalizeUrl(input.value);
    if (!parsed.ok) return "qrcode.png";
    try {
      const u = new URL(parsed.href);
      let s = u.hostname.replace(/^www\./i, "");
      const path = u.pathname.replace(/\/+$/, "");
      if (path && path !== "/") {
        s += "_" + path.replace(/^\/+/, "").replace(/\//g, "-");
      }
      s = sanitizeFileName(s).replace(/\s/g, "_").toLowerCase();
      if (!s || s === "_") s = "qrcode";
      if (s.length > 100) s = s.slice(0, 100);
      return s + ".png";
    } catch {
      return "qrcode.png";
    }
  }

  function canvasToBlobPng() {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("toBlob"));
      }, "image/png");
    });
  }

  function downloadWithAnchor(filename) {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function canUseNativeSavePicker() {
    return typeof window.showSaveFilePicker === "function" && window.isSecureContext;
  }

  async function saveWithNativePicker(suggestedName) {
    const blob = await canvasToBlobPng();
    const handle = await window.showSaveFilePicker({
      suggestedName: suggestedName,
      types: [
        {
          description: "PNG 이미지",
          accept: { "image/png": [".png"] },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  function openFallbackSaveDialog(suggestedFullName) {
    const base = suggestedFullName.replace(/\.png$/i, "");
    saveFilenameInput.value = base;
    saveDialog.showModal();
    queueMicrotask(function () {
      saveFilenameInput.focus();
      saveFilenameInput.select();
    });
  }

  btnDl.addEventListener("click", async function () {
    if (canvas.hidden) return;

    const suggested = suggestedPngNameFromInput();

    if (canUseNativeSavePicker()) {
      try {
        await saveWithNativePicker(suggested);
      } catch (e) {
        if (e && e.name === "AbortError") return;
        openFallbackSaveDialog(suggested);
      }
      return;
    }

    openFallbackSaveDialog(suggested);
  });

  saveDialogCancel.addEventListener("click", function () {
    saveDialog.close();
  });

  saveDialogForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const name = sanitizeFileName(saveFilenameInput.value) + ".png";
    saveDialog.close();
    downloadWithAnchor(name);
  });

  function renderQr(href) {
    if (typeof QRCode === "undefined") {
      showError("QR 라이브러리를 불러오지 못했습니다. 네트워크를 확인해 주세요.");
      return;
    }
    showError("");
    QRCode.toCanvas(
      canvas,
      href,
      {
        width: QR_SIZE,
        margin: 2,
        color: { dark: "#000000", light: "#ffffff" },
        errorCorrectionLevel: "M",
      },
      function (err) {
        if (err) {
          showError("QR을 만들 수 없습니다. 주소가 너무 길 수 있습니다.");
          setReady(false);
          return;
        }
        setReady(true);
      }
    );
  }

  btnGen.addEventListener("click", function () {
    const parsed = normalizeUrl(input.value);
    if (!parsed.ok) {
      showError(parsed.error);
      setReady(false);
      return;
    }
    renderQr(parsed.href);
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") btnGen.click();
  });

  setReady(false);
})();
