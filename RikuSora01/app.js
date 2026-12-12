(function () {
  const DEFAULT_BOOK = "vol01";
  const RATE_NORMAL = 1.0;
  const RATE_SLOW = 0.55;

  let currentAudio = null;
  let activeTrackKey = null;

  function getParams() {
    const p = new URLSearchParams(window.location.search);
    return {
      book: p.get("b") || p.get("book") || DEFAULT_BOOK,
      scene: p.get("s") || p.get("scene") || p.get("page") || "intro",
    };
  }

  function slugifyWord(word) {
    return String(word)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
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

  function setProgress(pct) {
    const bar = document.getElementById("progressFill");
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  function updatePlayingUI(trackKey) {
    const cardJa = document.getElementById("cardPhraseJa");
    const cardEn = document.getElementById("cardPhraseEn");
    const btnJa = document.getElementById("btnPhraseJa");
    const btnEn = document.getElementById("btnPhraseEn");
    const btnEnSlow = document.getElementById("btnPhraseEnSlow");

    const jaOn = trackKey === "phrase_ja";
    const enOn = trackKey === "phrase_en";
    const enSlowOn = trackKey === "phrase_en_slow";

    if (cardJa) cardJa.classList.toggle("is-playing", jaOn);
    if (cardEn) cardEn.classList.toggle("is-playing", enOn || enSlowOn);

    if (btnJa) {
      btnJa.classList.toggle("is-playing", jaOn);
      btnJa.textContent = jaOn ? "⏹ とめる" : "🔊 きく";
    }
    if (btnEn) {
      btnEn.classList.toggle("is-playing", enOn);
      btnEn.textContent = enOn ? "⏹ とめる" : "🔊 きく";
    }
    if (btnEnSlow) {
      btnEnSlow.classList.toggle("is-playing", enSlowOn);
      btnEnSlow.textContent = enSlowOn ? "⏹ とめる" : "🐢 ゆっくり";
    }

    document.querySelectorAll(".word-card").forEach((card) => {
      card.classList.toggle("is-playing", card.dataset.trackKey === trackKey);
    });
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
    activeTrackKey = null;
    updatePlayingUI(null);
    setProgress(0);
  }

  function speakFallback(text, langCode, rate, onDone) {
    if (!("speechSynthesis" in window)) {
      onDone();
      return;
    }
    const cleanText = String(text || "").replace(/\r?\n+/g, langCode.startsWith("ja") ? " " : " ").trim();
    if (!cleanText) {
      onDone();
      return;
    }

    const doSpeak = () => {
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = langCode;
      utter.rate = rate;
      utter.pitch = 1.05;

      // Android Chrome では localService=false の音声を選ぶと無音になることがあるため、
      // ローカル音声のみ優先選択し、見つからない場合は OS 標準 (utter.lang のみ) に任せる
      const voices = window.speechSynthesis.getVoices() || [];
      const prefix = langCode.slice(0, 2).toLowerCase();
      const localMatch =
        voices.find((v) => v.localService && v.lang.toLowerCase().replace("_", "-") === langCode.toLowerCase()) ||
        voices.find((v) => v.localService && v.lang.toLowerCase().startsWith(prefix));
      if (localMatch) {
        utter.voice = localMatch;
      }

      let progressTimer = null;
      let fakePct = 10;
      utter.onstart = () => {
        setProgress(fakePct);
        const step = rate < 0.7 ? 3.5 : 6;
        progressTimer = setInterval(() => {
          fakePct = Math.min(92, fakePct + step);
          setProgress(fakePct);
        }, 350);
      };
      utter.onend = () => {
        clearInterval(progressTimer);
        setProgress(100);
        setTimeout(() => setProgress(0), 350);
        onDone();
      };
      utter.onerror = () => {
        clearInterval(progressTimer);
        onDone();
      };

      window.speechSynthesis.speak(utter);
    };

    // Android Chrome で cancel() 直後の speak() が巻き込まれて無音になるバグを回避
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      setTimeout(doSpeak, 60);
    } else {
      doSpeak();
    }
  }

  /**
   * 共通トラック再生（MP3があれば優先再生、無ければブラウザ音声へ自動フォールバック）
   * rate: きく = 1.0 / ゆっくり = 0.55
   */
  function playTrack({ trackKey, mp3Path, fallbackText, langCode, rate = RATE_NORMAL }) {
    if (activeTrackKey === trackKey) {
      stopAllAudio();
      return;
    }

    stopAllAudio();
    activeTrackKey = trackKey;
    updatePlayingUI(trackKey);

    const runFallback = () => {
      if (activeTrackKey !== trackKey) return;
      speakFallback(fallbackText, langCode, rate, () => {
        if (activeTrackKey === trackKey) {
          activeTrackKey = null;
          updatePlayingUI(null);
        }
      });
    };

    if (!mp3Path) {
      runFallback();
      return;
    }

    const audio = new Audio(mp3Path);
    audio.preservesPitch = true;
    audio.webkitPreservesPitch = true;
    audio.playbackRate = rate;
    currentAudio = audio;

    audio.addEventListener("timeupdate", () => {
      if (audio.duration > 0) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    });

    audio.addEventListener("ended", () => {
      if (currentAudio === audio) {
        stopAllAudio();
      }
    });

    audio.addEventListener("error", () => {
      if (currentAudio !== audio) return;
      currentAudio = null;
      runFallback();
    });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        if (currentAudio === audio) {
          currentAudio = null;
          runFallback();
        }
      });
    }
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

      const hasJaPhrase = Boolean(page.text_ja && page.text_ja.trim());
      const hasEnPhrase = Boolean(page.text_en && page.text_en.trim());
      const phraseJaPath = page.audio_phrase_ja || `audio/${bookId}/phrase_ja/${page.id}.wav`;
      const phraseEnPath = page.audio_phrase_en || `audio/${bookId}/phrase_en/${page.id}.mp3`;

      const phrasesSection = document.getElementById("phrasesSection");
      const phraseJaWrap = document.getElementById("phraseJaWrap");
      const phraseEnWrap = document.getElementById("phraseEnWrap");
      const bookTextSection = document.getElementById("bookTextSection");

      if (hasJaPhrase || hasEnPhrase) {
        phrasesSection.hidden = false;
        bookTextSection.hidden = false;
      }
      if (hasJaPhrase) {
        phraseJaWrap.hidden = false;
        document.getElementById("phraseJaText").textContent = page.text_ja;
        document.getElementById("bookTextJa").textContent = page.text_ja;
      }
      if (hasEnPhrase) {
        phraseEnWrap.hidden = false;
        document.getElementById("phraseEnText").textContent = page.text_en;
        document.getElementById("bookTextEn").textContent = page.text_en;
      }

      const playPhraseJa = () =>
        playTrack({
          trackKey: "phrase_ja",
          mp3Path: phraseJaPath,
          fallbackText: page.text_ja,
          langCode: "ja-JP",
          rate: RATE_NORMAL,
        });

      const playPhraseEn = () =>
        playTrack({
          trackKey: "phrase_en",
          mp3Path: phraseEnPath,
          fallbackText: page.text_en,
          langCode: "en-US",
          rate: RATE_NORMAL,
        });

      const playPhraseEnSlow = () =>
        playTrack({
          trackKey: "phrase_en_slow",
          mp3Path: phraseEnPath,
          fallbackText: page.text_en,
          langCode: "en-US",
          rate: RATE_SLOW,
        });

      document.getElementById("btnPhraseJa").addEventListener("click", playPhraseJa);
      document.getElementById("btnPhraseEn").addEventListener("click", playPhraseEn);
      document.getElementById("btnPhraseEnSlow").addEventListener("click", playPhraseEnSlow);
      document.getElementById("btnInlinePhraseJa").addEventListener("click", playPhraseJa);
      document.getElementById("btnInlinePhraseEn").addEventListener("click", playPhraseEn);
      document.getElementById("btnInlinePhraseEnSlow").addEventListener("click", playPhraseEnSlow);

      // 単語カード（1.0x・MP3優先 → ブラウザ英語音声フォールバック）
      const wordsEl = document.getElementById("wordsGrid");
      wordsEl.innerHTML = "";
      (page.words || []).forEach((w) => {
        const slug = slugifyWord(w.en);
        const wordTrackKey = `word_${slug}`;
        const wordMp3 = w.audio || `audio/${bookId}/words/${slug}.mp3`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "word-card";
        btn.dataset.trackKey = wordTrackKey;
        btn.innerHTML = `
          <span class="word-en">🔊 ${w.en}</span>
          <span class="word-kana">${w.kana}</span>
          <span class="word-ja">${w.ja}</span>
        `;
        btn.addEventListener("click", () =>
          playTrack({
            trackKey: wordTrackKey,
            mp3Path: wordMp3,
            fallbackText: w.en,
            langCode: "en-US",
            rate: RATE_NORMAL,
          })
        );
        wordsEl.appendChild(btn);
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
