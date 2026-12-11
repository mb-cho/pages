(function () {
  const DEFAULT_BOOK = "vol01";
  let currentAudio = null;
  let activeLang = null;
  let playbackRate = 0.9; // 4-6歳児向けに少しゆっくりをデフォルト

  function getParams() {
    const p = new URLSearchParams(window.location.search);
    return {
      book: p.get("b") || p.get("book") || DEFAULT_BOOK,
      scene: p.get("s") || p.get("scene") || p.get("page") || "scene01",
    };
  }

  async function loadBook(bookId) {
    if (window.RIKU_SORA_BOOKS && window.RIKU_SORA_BOOKS[bookId]) {
      return window.RIKU_SORA_BOOKS[bookId];
    }
    const res = await fetch(`data/${encodeURIComponent(bookId)}.json`);
    if (!res.ok) {
      throw new Error(`Book data not found: ${bookId}`);
    }
    return res.json();
  }

  function resolvePage(book, sceneParam) {
    const norm = String(sceneParam).toLowerCase();
    let idx = book.pages.findIndex(
      (pg) =>
        pg.id.toLowerCase() === norm ||
        pg.id.toLowerCase() === `scene${norm.padStart(2, "0")}` ||
        String(pg.page_number) === norm
    );
    if (idx < 0) idx = 0;
    return { page: book.pages[idx], index: idx };
  }

  function stopAllAudio() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    activeLang = null;
    updatePlayingUI(null);
    setProgress(0);
  }

  function setProgress(pct) {
    const bar = document.getElementById("progressFill");
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  function setStatus(text, isFallback) {
    const el = document.getElementById("audioStatus");
    if (!el) return;
    el.innerHTML = `<span class="status-dot ${isFallback ? "fallback" : ""}"></span>${text}`;
  }

  function updatePlayingUI(lang) {
    const btnJa = document.getElementById("btnJa");
    const btnEn = document.getElementById("btnEn");
    if (!btnJa || !btnEn) return;

    btnJa.classList.toggle("is-playing", lang === "ja");
    btnEn.classList.toggle("is-playing", lang === "en");

    btnJa.querySelector(".play-icon").textContent = lang === "ja" ? "⏹" : "🔊";
    btnJa.querySelector(".play-main").textContent = lang === "ja" ? "とめる" : "にほんご";
    btnEn.querySelector(".play-icon").textContent = lang === "en" ? "⏹" : "🔊";
    btnEn.querySelector(".play-main").textContent = lang === "en" ? "Stop" : "English";
  }

  function speakFallback(text, langCode, uiLang, onDone) {
    if (!("speechSynthesis" in window)) {
      setStatus("このブラウザは音声再生に未対応です", true);
      onDone();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = langCode;
    utter.rate = playbackRate;
    utter.pitch = 1.08;

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((v) =>
      v.lang.toLowerCase().startsWith(langCode.slice(0, 2).toLowerCase())
    );
    if (preferred) utter.voice = preferred;

    let progressTimer = null;
    let fakePct = 8;
    utter.onstart = () => {
      setProgress(fakePct);
      progressTimer = setInterval(() => {
        fakePct = Math.min(92, fakePct + 4);
        setProgress(fakePct);
      }, 450);
    };
    utter.onend = () => {
      clearInterval(progressTimer);
      setProgress(100);
      setTimeout(() => setProgress(0), 400);
      onDone();
    };
    utter.onerror = () => {
      clearInterval(progressTimer);
      onDone();
    };

    if (uiLang) {
      setStatus("おためし自動よみあげ（MP3未配置時）", true);
    }
    window.speechSynthesis.speak(utter);
  }

  function playLanguage(page, lang) {
    if (activeLang === lang) {
      stopAllAudio();
      setStatus("ボタンをおして きいてみよう", false);
      return;
    }

    stopAllAudio();
    activeLang = lang;
    updatePlayingUI(lang);

    const mp3Path = lang === "ja" ? page.audio_ja : page.audio_en;
    const scriptText = lang === "ja" ? page.audio_script_ja : page.audio_script_en;
    const langCode = lang === "ja" ? "ja-JP" : "en-US";

    const audio = new Audio(mp3Path);
    audio.playbackRate = playbackRate;
    currentAudio = audio;

    audio.addEventListener("playing", () => {
      setStatus(lang === "ja" ? "にほんご さいせいちゅう♪" : "Playing English♪", false);
    });

    audio.addEventListener("timeupdate", () => {
      if (audio.duration > 0) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    });

    audio.addEventListener("ended", () => {
      stopAllAudio();
      setStatus("もういちど きくときは ボタンをおしてね", false);
    });

    audio.addEventListener("error", () => {
      if (currentAudio !== audio) return;
      // MP3がまだ配置されていない試作時は自動でブラウザ音声合成にフォールバック
      currentAudio = null;
      speakFallback(scriptText, langCode, lang, () => {
        if (activeLang === lang) {
          activeLang = null;
          updatePlayingUI(null);
          setStatus("もういちど きくときは ボタンをおしてね", true);
        }
      });
    });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // 自動フォールバック（errorイベントが発火しない環境向け）
        if (currentAudio === audio) {
          currentAudio = null;
          speakFallback(scriptText, langCode, lang, () => {
            if (activeLang === lang) {
              activeLang = null;
              updatePlayingUI(null);
              setStatus("もういちど きくときは ボタンをおしてね", true);
            }
          });
        }
      });
    }
  }

  function speakWord(word) {
    stopAllAudio();
    setStatus(`えいたんご「${word}」`, true);
    speakFallback(word, "en-US", null, () => {
      setStatus("ボタンをおして きいてみよう", false);
    });
  }

  async function initPlayer() {
    const { book: bookId, scene } = getParams();
    try {
      const book = await loadBook(bookId);
      const { page, index } = resolvePage(book, scene);

      document.title = `${page.title_ja} | ${book.series_title_ja}`;
      document.getElementById("bookSeries").textContent = `${book.series_title_ja} ① ${book.title_ja}`;
      document.getElementById("pageBadge").textContent = page.spread_label;
      document.getElementById("sceneTitleJa").textContent = page.title_ja;
      document.getElementById("sceneTitleEn").textContent = page.title_en;

      document.getElementById("scriptJa").textContent = page.audio_script_ja;
      document.getElementById("scriptEn").textContent = page.audio_script_en;
      document.getElementById("bookTextJa").textContent = page.text_ja;
      document.getElementById("bookTextEn").textContent = page.text_en;

      const wordsEl = document.getElementById("wordsGrid");
      wordsEl.innerHTML = "";
      (page.words || []).forEach((w) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "word-card";
        btn.innerHTML = `
          <span class="word-en">🔊 ${w.en}</span>
          <span class="word-kana">${w.kana}</span>
          <span class="word-ja">${w.ja}</span>
        `;
        btn.addEventListener("click", () => speakWord(w.en));
        wordsEl.appendChild(btn);
      });

      document.getElementById("btnJa").addEventListener("click", () => playLanguage(page, "ja"));
      document.getElementById("btnEn").addEventListener("click", () => playLanguage(page, "en"));

      document.querySelectorAll(".speed-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          playbackRate = parseFloat(btn.dataset.rate);
          document.querySelectorAll(".speed-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          if (currentAudio) currentAudio.playbackRate = playbackRate;
        });
      });

      const prevBtn = document.getElementById("prevPage");
      const nextBtn = document.getElementById("nextPage");
      if (index > 0) {
        const prev = book.pages[index - 1];
        prevBtn.href = `player.html?b=${encodeURIComponent(bookId)}&s=${encodeURIComponent(prev.id)}`;
        prevBtn.classList.remove("disabled");
      } else {
        prevBtn.classList.add("disabled");
      }
      if (index < book.pages.length - 1) {
        const next = book.pages[index + 1];
        nextBtn.href = `player.html?b=${encodeURIComponent(bookId)}&s=${encodeURIComponent(next.id)}`;
        nextBtn.classList.remove("disabled");
      } else {
        nextBtn.classList.add("disabled");
      }
    } catch (err) {
      document.getElementById("sceneTitleJa").textContent = "ページが みつかりません";
      document.getElementById("sceneTitleEn").textContent = String(err.message);
    }
  }

  async function initIndex() {
    const bookId = new URLSearchParams(window.location.search).get("b") || DEFAULT_BOOK;
    try {
      const book = await loadBook(bookId);
      document.getElementById("indexSeries").textContent = book.series_title_ja;
      document.getElementById("indexTitleJa").textContent = `① ${book.title_ja}`;
      document.getElementById("indexTitleEn").textContent = book.title_en;

      const list = document.getElementById("sceneList");
      list.innerHTML = "";
      book.pages.forEach((pg) => {
        const a = document.createElement("a");
        a.className = "scene-item";
        a.href = `player.html?b=${encodeURIComponent(bookId)}&s=${encodeURIComponent(pg.id)}`;
        a.innerHTML = `
          <span class="scene-num">${pg.spread_label}</span>
          <span class="scene-meta">
            <span class="scene-meta-ja">${pg.title_ja}</span>
            <span class="scene-meta-en">${pg.title_en}</span>
          </span>
          <span aria-hidden="true">▶</span>
        `;
        list.appendChild(a);
      });
    } catch (err) {
      document.getElementById("indexTitleJa").textContent = "データを よみこめませんでした";
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
    if (document.body.dataset.page === "player") {
      initPlayer();
    } else if (document.body.dataset.page === "index") {
      initIndex();
    }
  });
})();
