/* ==========================================================================
   Interactive Medical Journal Reader — Router, State & View Renderers
   ========================================================================== */

(function () {
  const { ICONS, MORNING_EMBLEM, JOURNAL_BADGES, ARTWORKS } = window.UI;
  const DATA = window.APP_DATA;

  const state = {
    view: "today", // today | morning | cardio | journals | reader-text | reader-pdf | access | reader-ai | library | diary | notes
    tab: "read",   // read | library | diary | notes
    history: [],
    articleId: "peptides",
    readerMode: "text", // text | pdf
    readerTheme: "paper", // paper | white | sepia | night
    fontScale: 1,
    journalQuery: "",
    libraryFilter: "saved", // saved | offline
    selectedDiaryDate: 19,
    bookmarks: new Set(["peptides", "deskilling"]),
    subscribed: new Set(DATA.journals.filter((j) => j.subscribed).map((j) => j.id)),
    accessTimer: null,
  };

  const viewEl = document.getElementById("view-container");
  const phoneEl = document.getElementById("phone-shell");
  const tabbarEl = document.getElementById("glass-tabbar");
  const readerToolbarEl = document.getElementById("reader-toolbar");
  const readerProgressEl = document.getElementById("reader-progress-fill");
  const readerBookmarkBtn = document.getElementById("reader-bookmark-btn");
  const sheetBackdropEl = document.getElementById("sheet-backdrop");
  const sheetPanelEl = document.getElementById("sheet-panel");
  const toastEl = document.getElementById("toast");
  const railNavEl = document.getElementById("screen-rail-nav");

  let toastTimer = null;

  /* ---------------- Utilities ---------------- */

  function hydrateIcons(root = document) {
    root.querySelectorAll("[data-icon]").forEach((el) => {
      const key = el.dataset.icon;
      if (ICONS[key]) el.innerHTML = ICONS[key];
    });
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 1850);
  }

  function closeSheet() {
    sheetBackdropEl.classList.add("hidden");
    sheetPanelEl.classList.add("hidden");
    sheetPanelEl.innerHTML = "";
  }

  function openSheet(html) {
    sheetPanelEl.innerHTML = html;
    sheetBackdropEl.classList.remove("hidden");
    sheetPanelEl.classList.remove("hidden");
  }

  function navigate(nextView, opts = {}) {
    clearTimeout(state.accessTimer);
    closeSheet();

    if (!opts.replace && nextView !== state.view) {
      state.history.push({ view: state.view, articleId: state.articleId, readerMode: state.readerMode });
      if (state.history.length > 20) state.history.shift();
    }

    if (opts.articleId) state.articleId = opts.articleId;
    if (opts.readerMode) state.readerMode = opts.readerMode;
    if (opts.tab) state.tab = opts.tab;

    state.view = nextView;
    render();
    viewEl.scrollTop = 0;

    // Auto-transition from Checking Library Access -> AI Article Reader when triggered interactively
    if (nextView === "access" && opts.autoAdvance) {
      state.accessTimer = setTimeout(() => {
        if (state.view === "access") {
          navigate("reader-ai", { articleId: "deskilling", readerMode: "text", replace: true });
        }
      }, 1700);
    }
  }

  function goBack() {
    clearTimeout(state.accessTimer);
    if (state.history.length > 0) {
      const prev = state.history.pop();
      state.view = prev.view;
      state.articleId = prev.articleId;
      state.readerMode = prev.readerMode;
      if (["today", "morning", "cardio", "journals"].includes(state.view)) state.tab = "read";
      render();
      viewEl.scrollTop = 0;
    } else {
      navigate("today", { tab: "read", replace: true });
    }
  }

  function toggleBookmark(id, e) {
    if (e) e.stopPropagation();
    if (state.bookmarks.has(id)) {
      state.bookmarks.delete(id);
      showToast("Removed from Library");
    } else {
      state.bookmarks.add(id);
      showToast("Saved to Library");
    }
    renderChrome();
    // Update visible bookmark icons without resetting scroll
    viewEl.querySelectorAll(`[data-bookmark-id="${id}"]`).forEach((btn) => {
      btn.innerHTML = state.bookmarks.has(id) ? ICONS.bookmarkFilled : ICONS.bookmark;
      btn.setAttribute("aria-pressed", state.bookmarks.has(id) ? "true" : "false");
    });
    if (state.view === "library") render();
  }

  function openArticle(id) {
    if (id === "deskilling") {
      navigate("access", { articleId: "deskilling", autoAdvance: true });
    } else if (id === "peptides") {
      navigate("reader-text", { articleId: "peptides", readerMode: "text" });
    } else {
      navigate("reader-text", { articleId: id, readerMode: "text" });
    }
  }

  /* ---------------- Shared Components ---------------- */

  function renderArticleRow(article, { metaKey = "metaToday", showBookmark = false } = {}) {
    const isSaved = state.bookmarks.has(article.id);
    const meta = article[metaKey] || `${article.journalShort} · ${article.date}`;
    return `
      <article class="article-row" data-article-id="${article.id}" role="button" tabindex="0">
        <div class="article-thumb">${ARTWORKS[article.art] || ARTWORKS.peptides}</div>
        <div class="article-content">
          <h3 class="article-title">${article.title}</h3>
          <p class="article-meta">${meta}</p>
        </div>
        ${
          showBookmark
            ? `<button type="button" class="article-bookmark-btn" data-bookmark-id="${article.id}" aria-label="Bookmark article" aria-pressed="${isSaved}">
                 ${isSaved ? ICONS.bookmarkFilled : ICONS.bookmark}
               </button>`
            : ""
        }
      </article>
    `;
  }

  /* ---------------- Views ---------------- */

  function renderToday() {
    const hero = DATA.articles.peptides;
    const progressPct = Math.round((hero.currentPage / hero.pages) * 100);
    const railJournals = ["daily", "cardio", "ehj", "ha", "jamahf", "bmj", "lancet", "nature"];

    return `
      <div class="today-page view-enter">
        <header class="today-header">
          <h1 class="today-title">Today</h1>
          <div class="today-actions">
            <button type="button" class="glass-circle-btn" id="today-search-btn" aria-label="Search journals">
              ${ICONS.search}
            </button>
            <button type="button" class="glass-circle-btn" id="today-profile-btn" aria-label="Account profile">
              ${ICONS.profile}
            </button>
          </div>
        </header>

        <!-- Continue Reading Hero Card -->
        <section class="hero-card" id="hero-resume-card" role="button" tabindex="0" aria-label="Resume reading ${hero.title}">
          <div class="hero-meta-row">
            <span>CONTINUE READING</span>
            <span class="hero-page-count">Page ${hero.currentPage} of ${hero.pages}</span>
          </div>
          <div class="hero-body">
            <div class="hero-thumb-wrap">
              <div class="hero-thumb">${ARTWORKS[hero.art]}</div>
            </div>
            <div class="hero-info">
              <div class="hero-journal">${hero.journal}</div>
              <h2 class="hero-title">${hero.title}</h2>
              <p class="hero-author">${hero.authorsHero}</p>
              <button type="button" class="resume-btn" id="hero-resume-btn">
                <span>Resume</span>
                ${ICONS.arrowRight}
              </button>
            </div>
          </div>
          <div class="hero-progress-track">
            <div class="hero-progress-fill" style="width:${progressPct}%"></div>
          </div>
        </section>

        <!-- Your Journals -->
        <section class="journals-section">
          <div class="section-header">
            <button type="button" class="section-heading-link" id="open-journals-btn">
              <span>Your journals</span>
              <span class="chevron-green">${ICONS.chevronRight}</span>
            </button>
            <button type="button" class="section-action-link" id="new-feed-btn">
              ${ICONS.plus}
              <span>New feed</span>
            </button>
          </div>
          <div class="journal-rail">
            ${railJournals
              .map((id) => {
                const j = DATA.journals.find((x) => x.id === id);
                return `<button type="button" class="journal-badge-btn" data-journal-badge="${j.id}" aria-label="${j.name}">
                  ${JOURNAL_BADGES[j.badge]}
                </button>`;
              })
              .join("")}
          </div>
        </section>

        <!-- Reading Diary -->
        <section class="diary-section">
          <div class="section-header">
            <h2 class="section-heading">Reading diary</h2>
            <button type="button" class="diary-arrow-btn" id="open-diary-btn" aria-label="Open reading diary">
              ${ICONS.arrowRight}
            </button>
          </div>
          <div class="diary-strip">
            ${DATA.diaryWeek
              .map((d) => {
                const numClass = d.numStyle === "dark" ? "dark" : d.numStyle === "muted" ? "muted" : "";
                return `
                  <div class="diary-col">
                    <span class="diary-weekday">${d.day}</span>
                    <button type="button" class="diary-tile ${d.isToday ? "today" : ""}" data-diary-date="${d.date}" aria-label="December ${d.date}, ${d.papers} papers">
                      ${d.art ? ARTWORKS[d.art] : ""}
                      <span class="diary-num ${numClass}">${d.date}</span>
                    </button>
                  </div>
                `;
              })
              .join("")}
          </div>
        </section>

        <!-- From your journals -->
        <section>
          <div class="section-header" style="margin-bottom: 4px;">
            <h2 class="section-heading">From your journals</h2>
          </div>
          <div class="article-list">
            ${DATA.todayList.map((id) => renderArticleRow(DATA.articles[id], { metaKey: "metaToday" })).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function renderCardioFeed() {
    return `
      <div class="feed-page theme-cardio view-enter">
        <header class="subpage-topbar">
          <button type="button" class="glass-circle-btn" data-back aria-label="Back">${ICONS.chevronLeft}</button>
          <button type="button" class="glass-circle-btn" id="feed-more-btn" aria-label="Feed options">${ICONS.more}</button>
        </header>
        <div class="feed-hero">
          <div class="feed-emblem-cardio">${JOURNAL_BADGES.cardioOnly}</div>
          <h1 class="feed-hero-title">Cardiometabolic<br/>prevention</h1>
        </div>
        <div class="article-list">
          ${DATA.cardioList
            .map((id) => renderArticleRow(DATA.articles[id], { metaKey: "metaCardio", showBookmark: true }))
            .join("")}
        </div>
      </div>
    `;
  }

  function renderMorningReport() {
    return `
      <div class="feed-page theme-morning view-enter">
        <header class="subpage-topbar">
          <button type="button" class="glass-circle-btn" data-back aria-label="Back">${ICONS.chevronLeft}</button>
          <div class="glass-pill-group">
            <button type="button" id="morning-filter-btn" aria-label="Customize report">${ICONS.sliders}</button>
            <button type="button" id="morning-bell-btn" aria-label="Notification preferences">${ICONS.bell}</button>
          </div>
        </header>
        <div class="feed-hero">
          <div class="feed-emblem-morning">${MORNING_EMBLEM}</div>
          <h1 class="feed-hero-title">Morning Report</h1>
          <p class="feed-hero-date">Saturday, December 19</p>
          <button type="button" class="feed-hero-link" id="morning-today-link">
            <span>3 papers dated today</span>
            ${ICONS.arrowRight}
          </button>
        </div>
        <div class="article-list">
          ${DATA.morningList
            .map((id) => renderArticleRow(DATA.articles[id], { metaKey: "metaMorning", showBookmark: true }))
            .join("")}
        </div>
      </div>
    `;
  }

  function renderJournalsDirectory() {
    const q = state.journalQuery.trim().toLowerCase();
    const list = DATA.journals
      .filter((j) => j.id !== "daily" && j.id !== "cardio" && j.id !== "ehj" && j.id !== "ha" && j.id !== "jamahf")
      .filter((j) => !q || j.name.toLowerCase().includes(q) || (j.issn && j.issn.toLowerCase().includes(q)) || j.short.toLowerCase().includes(q));

    return `
      <div class="journals-dir-page view-enter">
        <header class="subpage-topbar subpage-topbar-solid">
          <button type="button" class="glass-circle-btn" data-back aria-label="Back">${ICONS.chevronLeft}</button>
          <h1 class="subpage-title">Journals</h1>
          <span class="topbar-spacer"></span>
        </header>
        <div class="search-box">
          ${ICONS.search}
          <input type="text" id="journal-search-input" value="${state.journalQuery.replace(/"/g, "&quot;")}" placeholder="Journal title or ISSN" aria-label="Search journal title or ISSN" autocomplete="off" />
        </div>
        <div class="journal-dir-list">
          ${
            list.length
              ? list
                  .map((j) => {
                    const isSub = state.subscribed.has(j.id);
                    return `
                      <div class="journal-dir-row" data-toggle-journal="${j.id}" role="button" tabindex="0">
                        <div class="journal-dir-badge">${JOURNAL_BADGES[j.badge]}</div>
                        <span class="journal-dir-name">${j.name}</span>
                        <span class="journal-dir-check ${isSub ? "" : "unsubscribed"}">${isSub ? ICONS.check : ""}</span>
                      </div>
                    `;
                  })
                  .join("")
              : `<div class="empty-state">No journals match “${state.journalQuery}”.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderReaderTopbar(article, isPdf) {
    return `
      <header class="reader-topbar">
        <button type="button" class="reader-back-btn" data-back aria-label="Back">${ICONS.chevronLeft}</button>
        <button type="button" class="reader-page-picker" id="reader-page-picker">
          <span>${article.currentPage} / ${article.pages}</span>
          ${ICONS.chevronDown}
        </button>
        <span class="reader-top-title">${article.shortTitle || article.title}</span>
        <button type="button" class="mode-toggle-pill ${isPdf ? "is-text" : ""}" id="toggle-reader-mode">
          ${isPdf ? "Text" : "PDF"}
        </button>
        <button type="button" class="reader-more-btn" id="reader-more-btn" aria-label="Article options">${ICONS.more}</button>
      </header>
    `;
  }

  function renderReaderText() {
    const article = DATA.articles[state.articleId] || DATA.articles.peptides;
    return `
      <div class="reader-page view-enter">
        ${renderReaderTopbar(article, false)}
        <article class="reader-article-wrap">
          <div class="reader-hero-image">${ARTWORKS[article.art] || ARTWORKS.peptides}</div>
          <p class="reader-journal-label">${article.journal}</p>
          <h1 class="reader-headline">${article.title}</h1>
          <p class="reader-authors">${article.authorsFull || article.authorsHero || ""}</p>
          <div class="reader-prose">
            ${(article.paragraphs || []).map((p) => `<p>${p}</p>`).join("")}
          </div>
        </article>
      </div>
    `;
  }

  function renderReaderPdf() {
    const article = DATA.articles[state.articleId] || DATA.articles.peptides;
    return `
      <div class="reader-page view-enter" style="background: var(--bg-pdf-backdrop);">
        ${renderReaderTopbar(article, true)}
        <div class="pdf-stage">
          <!-- Page 1 Sheet -->
          <section class="pdf-sheet" aria-label="PDF page 1">
            <div class="pdf-navy-bar"></div>
            <div class="pdf-masthead-row">
              <div class="pdf-masthead"><strong>JAMA</strong> <span>Health Forum</span><span style="font-size:9px;opacity:.5">.</span></div>
              <span class="pdf-lock-icon" aria-label="Open access">${ICONS.lockOpen}</span>
            </div>
            <div class="pdf-kicker">Viewpoint</div>
            <h1 class="pdf-title">${article.title}</h1>
            <p class="pdf-byline">${article.authorsFull || "Brian P. Walcott, MD; Leigh Baxt, PhD"}</p>
            <div class="pdf-red-rule"></div>
            <div class="pdf-grid">
              <div class="pdf-body">
                <p>On July 23 and 24, 2026, the US Food and Drug Administration (FDA) Pharmacy Compounding Advisory Committee recommended that 6 of 7 synthetic peptides, BPC-157, KPV, TB-500, MOTS-c, epitalon, and semax, be listed as eligible for pharmacy compounding under section 503A of the Federal Food, Drug, and Cosmetic Act; emideltide was rejected.<sup>1</sup> The FDA’s own scientific reviewers advised against all 7. The votes are advisory and change requires rulemaking, but if adopted, physicians nationwide could lawfully prescribe peptides lacking adequate human safety and efficacy data. We argue that the standard for 503A listing is too lenient and should be higher; it lets a substance reach patients without evidence that it works, and patients and clinicians will read listing as approval.</p>
                <p>Peptides are short chains of amino acids, typically fewer than 50, that act as signals between cells; insulin and semaglutide are peptides that completed drug development.<sup>2</sup> The substances before the committee are different: none are FDA approved, and most are bought online from vendors who label them for research use, not human consumption, to place the sale beyond the FDA’s reach. They are promoted on social media through affiliates profiting from their sale, where awareness is highest among adolescent boys and young men.<sup>3</sup> A 2026 review found human evidence for the most popular limited to a few small, mostly uncontrolled studies.</p>
                <p>Compounding is the preparation of a drug by a pharmacist for a patient who cannot use an approved product as manufactured; it is regulated primarily by state boards of pharmacy. Federal law recognizes 2 tiers.<sup>4</sup> Section 503B outsourcing facilities follow current good manufacturing practice and must report adverse events to the FDA. Section 503A pharmacies are exempt from manufacturing standards, adequate-directions labeling, and new drug approval.</p>
                <p>Four criteria govern 503A listing: physicochemical characterization, safety in compounded products, historical use, and evidence of effectiveness or ineffectiveness if any exists at all.<sup>5</sup> For KPV, MOTS-c, and TB-500, reviewers identified no human data. For BPC-157, 5 studies enrolled about 80 people; the largest, a 2005 randomized trial reported only as an abstract, found no difference from placebo.</p>
              </div>
              <aside class="pdf-aside">
                Author affiliations and article information are listed at the end of this article.
              </aside>
            </div>
            <div class="pdf-oa-note">
              <strong>Open Access:</strong> This is an open access article distributed under the terms of the CC-BY-NC-ND License, which does not permit alteration or commercial use.
            </div>
            <div class="pdf-footer-meta">
              <span>${article.citation || "JAMA Health Forum. 2026;7(12):e264827."} doi:${article.doi || "10.1001/jamahealthforum.2026.4827"}</span>
              <span>December 18, 2026 &nbsp; 1/3</span>
            </div>
          </section>

          <div class="pdf-download-stamp">Downloaded from jamanetwork.com by guest on 12/19/2026</div>

          <!-- Page 2 Sheet -->
          <section class="pdf-sheet" aria-label="PDF page 2">
            <div class="pdf-navy-bar" style="width: 36px; height: 4px;"></div>
            <div class="pdf-page2-header">
              <span><strong>JAMA Health Forum</strong> | <span class="viewpoint">Viewpoint</span></span>
              <span>${article.title}</span>
            </div>
            <div class="pdf-body" style="max-width: 274px;">
              <p>Members who voted yes made 3 arguments. First, that the question was whether the substances met the 503A criteria, not whether they would merit drug approval.<sup>1</sup> That is correct as law, and that is the problem. A member who judges a compound harmless and widely used can vote to list it within the law. Second, that licensed clinicians have used these compounds for years. How often is unknown: 503A pharmacies need not report what they compound, and the FDA judged the extent of compounding unclear for all 6.<sup>1</sup> What it found was marketing by wellness clinics and online sellers for unproven uses, such as healing and antiaging. That shows demand, not benefit; the FDA found no study of any compounded formulation of semax or epitalon.<sup>1</sup></p>
              <p>Third, that a lawful channel would draw patients out of a gray market in which 41.6% of more than 6000 samples failed compounding-level purity, dose, or identity standards.<sup>7</sup> Dissenting members answered at the time: one warned the public would read a yes vote as endorsement, another that the committee was “responding to a market-induced demand rather than a decision based on solid science.” The committee that applied this standard was not the one that applied it before. Eight voting members rotated off the panel in 2024 and 2025, and procedural norms for evidentiary thresholds shifted alongside public commentary.</p>
              <p>Clinicians counseling patients who ask about compounded peptides should separate molecular plausibility from demonstrated human outcomes. While early preclinical signals in rodent injury models generate enthusiasm, randomized human trials with prespecified clinical end points, verified dosing purity, and active safety monitoring remain indispensable before routine clinical adoption.</p>
              <p>Reforming section 503A need not impede genuine compounding for patients with documented allergies or pediatric dosing needs. Rather, establishing a minimum threshold of human safety and efficacy evidence for novel active ingredients would align pharmacy compounding with the public trust patients expect from regulated prescriptions.</p>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function renderAccessCheck() {
    const article = DATA.articles.deskilling;
    return `
      <div class="access-page view-enter">
        <header style="padding: 4px 0;">
          <button type="button" class="reader-back-btn" data-back aria-label="Back">${ICONS.chevronLeft}</button>
        </header>
        <div class="access-center">
          <div class="access-stack" aria-hidden="true">
            <div class="stack-card back-1"></div>
            <div class="stack-card back-2"></div>
            <div class="stack-card front">${ARTWORKS.aiStamp}</div>
          </div>
          <h1 class="access-title">${article.title}</h1>
          <p class="access-status">
            <span class="access-pulse"></span>
            <span>Checking library access...</span>
          </p>
        </div>
      </div>
    `;
  }

  function renderReaderAi() {
    const article = DATA.articles.deskilling;
    return `
      <div class="reader-page view-enter">
        ${renderReaderTopbar(article, false)}
        <article class="reader-article-wrap">
          <p class="reader-authors" style="margin-top:4px;">${article.authorsFull}</p>
          <p class="reader-dates">${article.datesBlock.replace(/\n/g, "<br/>")}</p>
          <h2 class="reader-section-title" id="sec-abstract">Abstract</h2>
          <div class="reader-prose">
            <p>${article.abstract}</p>
          </div>
          <h2 class="reader-section-title" id="sec-introduction">Introduction</h2>
          <div class="reader-prose">
            <p>${article.introduction}</p>
          </div>
        </article>
      </div>
    `;
  }

  function renderLibrary() {
    const savedList = Object.values(DATA.articles).filter((a) =>
      state.libraryFilter === "offline" ? a.offline : state.bookmarks.has(a.id)
    );
    return `
      <div class="tab-page view-enter">
        <h1 class="tab-page-title">Library</h1>
        <div class="segment-pills">
          <button type="button" class="segment-pill ${state.libraryFilter === "saved" ? "active" : ""}" data-lib-filter="saved">Saved (${state.bookmarks.size})</button>
          <button type="button" class="segment-pill ${state.libraryFilter === "offline" ? "active" : ""}" data-lib-filter="offline">Offline</button>
        </div>
        <div class="article-list">
          ${
            savedList.length
              ? savedList.map((a) => renderArticleRow(a, { showBookmark: true })).join("")
              : `<div class="empty-state">No papers saved here yet. Tap any bookmark icon while reading to keep it handy.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderDiary() {
    const activeDay = DATA.diaryWeek.find((d) => d.date === state.selectedDiaryDate) || DATA.diaryWeek[6];
    return `
      <div class="tab-page view-enter">
        <h1 class="tab-page-title">Reading diary</h1>
        <p style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--brand-green);margin-bottom:14px;">December 2026</p>
        <div class="diary-month-grid">
          ${DATA.diaryWeek
            .map((d) => {
              const selected = d.date === state.selectedDiaryDate;
              return `
                <div class="diary-col">
                  <span class="diary-weekday">${d.day}</span>
                  <button type="button" class="diary-tile ${selected ? "today" : ""}" data-select-diary="${d.date}">
                    ${d.art ? ARTWORKS[d.art] : ""}
                    <span class="diary-num ${d.numStyle === "dark" ? "dark" : d.numStyle === "muted" ? "muted" : ""}">${d.date}</span>
                  </button>
                </div>
              `;
            })
            .join("")}
        </div>
        <div class="diary-day-summary">
          <h2 style="font-family:var(--font-serif);font-size:22px;margin-bottom:6px;">December ${activeDay.date}, 2026</h2>
          <p style="font-size:13px;font-weight:600;color:var(--brand-green);margin-bottom:10px;">${activeDay.papers} ${activeDay.papers === 1 ? "paper" : "papers"} read</p>
          <p style="font-size:14.5px;line-height:1.5;color:var(--ink-secondary);">${activeDay.note}</p>
        </div>
      </div>
    `;
  }

  function renderNotes() {
    return `
      <div class="tab-page view-enter">
        <h1 class="tab-page-title">Notes</h1>
        ${DATA.notes
          .map(
            (n) => `
              <div class="note-card" data-open-note="${n.articleId}" role="button" tabindex="0">
                <p class="note-quote">“${n.quote}”</p>
                <p class="note-source">${n.meta}</p>
              </div>
            `
          )
          .join("")}
      </div>
    `;
  }

  /* ---------------- Chrome Sync & Event Binding ---------------- */

  function renderChrome() {
    const isReader = ["reader-text", "reader-pdf", "reader-ai"].includes(state.view);
    const isAccess = state.view === "access";

    tabbarEl.classList.toggle("hidden", isReader || isAccess);
    readerToolbarEl.classList.toggle("hidden", !isReader);

    phoneEl.dataset.readerTheme = isReader ? state.readerTheme : "paper";
    phoneEl.style.setProperty("--reader-font-scale", String(state.fontScale));

    tabbarEl.querySelectorAll(".tab-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === state.tab);
    });

    if (isReader) {
      const article = DATA.articles[state.articleId] || DATA.articles.peptides;
      const pct = Math.max(12, Math.round((article.currentPage / article.pages) * 100));
      readerProgressEl.style.width = `${state.view === "reader-ai" ? 10 : pct}%`;
      readerBookmarkBtn.innerHTML = state.bookmarks.has(article.id) ? ICONS.bookmarkFilled : ICONS.bookmark;
    }

    railNavEl.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.jump === state.view);
    });
  }

  function bindViewEvents() {
    viewEl.querySelectorAll("[data-back]").forEach((btn) => btn.addEventListener("click", goBack));

    viewEl.querySelectorAll("[data-article-id]").forEach((row) => {
      row.addEventListener("click", () => openArticle(row.dataset.articleId));
    });

    viewEl.querySelectorAll("[data-bookmark-id]").forEach((btn) => {
      btn.addEventListener("click", (e) => toggleBookmark(btn.dataset.bookmarkId, e));
    });

    // Today handlers
    const heroCard = document.getElementById("hero-resume-card");
    if (heroCard) {
      heroCard.addEventListener("click", () => navigate("reader-text", { articleId: "peptides", readerMode: "text" }));
    }
    const openJournalsBtn = document.getElementById("open-journals-btn");
    if (openJournalsBtn) openJournalsBtn.addEventListener("click", () => navigate("journals"));
    const newFeedBtn = document.getElementById("new-feed-btn");
    if (newFeedBtn) newFeedBtn.addEventListener("click", () => navigate("journals"));
    const openDiaryBtn = document.getElementById("open-diary-btn");
    if (openDiaryBtn) openDiaryBtn.addEventListener("click", () => navigate("diary", { tab: "diary" }));
    const searchBtn = document.getElementById("today-search-btn");
    if (searchBtn) searchBtn.addEventListener("click", () => navigate("journals"));
    const profileBtn = document.getElementById("today-profile-btn");
    if (profileBtn) {
      profileBtn.addEventListener("click", () =>
        openSheet(`
          <div class="sheet-title"><span>Reading profile</span><button class="sheet-close" id="close-sheet-btn">Done</button></div>
          <p style="font-size:14px;color:var(--ink-secondary);line-height:1.5;margin-bottom:12px;">
            Subscribed to <strong>${state.subscribed.size}</strong> medical journals with <strong>${state.bookmarks.size}</strong> saved papers in your Library.
          </p>
          <p style="font-size:12.5px;color:var(--ink-muted);">Institutional library access: Connected</p>
        `)
      );
    }

    viewEl.querySelectorAll("[data-journal-badge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.journalBadge;
        if (id === "daily") navigate("morning");
        else if (id === "cardio") navigate("cardio");
        else navigate("journals");
      });
    });

    viewEl.querySelectorAll("[data-diary-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedDiaryDate = Number(btn.dataset.diaryDate);
        navigate("diary", { tab: "diary" });
      });
    });

    // Morning Report & Cardio handlers
    const morningLink = document.getElementById("morning-today-link");
    if (morningLink) morningLink.addEventListener("click", () => openArticle("pregnancy"));
    const morningFilter = document.getElementById("morning-filter-btn");
    if (morningFilter) morningFilter.addEventListener("click", () => showToast("Edition filters ready"));
    const morningBell = document.getElementById("morning-bell-btn");
    if (morningBell) morningBell.addEventListener("click", () => showToast("Daily 7:00 AM briefing enabled"));
    const feedMore = document.getElementById("feed-more-btn");
    if (feedMore) feedMore.addEventListener("click", () => navigate("journals"));

    // Journals Directory search + toggles
    const searchInput = document.getElementById("journal-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.journalQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("journal-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    viewEl.querySelectorAll("[data-toggle-journal]").forEach((row) => {
      row.addEventListener("click", () => {
        const id = row.dataset.toggleJournal;
        if (state.subscribed.has(id)) {
          state.subscribed.delete(id);
          showToast("Removed from Your journals");
        } else {
          state.subscribed.add(id);
          showToast("Added to Your journals");
        }
        render();
      });
    });

    // Reader controls
    const modeToggle = document.getElementById("toggle-reader-mode");
    if (modeToggle) {
      modeToggle.addEventListener("click", () => {
        if (state.view === "reader-pdf") {
          navigate("reader-text", { readerMode: "text", replace: true });
        } else {
          navigate("reader-pdf", { readerMode: "pdf", replace: true });
        }
      });
    }

    const pagePicker = document.getElementById("reader-page-picker");
    if (pagePicker) {
      pagePicker.addEventListener("click", () => {
        const article = DATA.articles[state.articleId] || DATA.articles.peptides;
        openSheet(`
          <div class="sheet-title"><span>Jump to page</span><button class="sheet-close" id="close-sheet-btn">Done</button></div>
          <div class="aa-row">
            ${Array.from({ length: Math.min(article.pages, 4) }, (_, idx) => {
              const p = idx + 1;
              return `<button class="aa-btn" data-set-page="${p}" style="${article.currentPage === p ? "background:var(--brand-green);color:#fff;" : ""}">Page ${p}</button>`;
            }).join("")}
          </div>
        `);
      });
    }

    const readerMore = document.getElementById("reader-more-btn");
    if (readerMore) {
      readerMore.addEventListener("click", () => showToast("Offline copy available"));
    }

    // Library / Diary / Notes tab handlers
    viewEl.querySelectorAll("[data-lib-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.libraryFilter = btn.dataset.libFilter;
        render();
      });
    });
    viewEl.querySelectorAll("[data-select-diary]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedDiaryDate = Number(btn.dataset.selectDiary);
        render();
      });
    });
    viewEl.querySelectorAll("[data-open-note]").forEach((card) => {
      card.addEventListener("click", () => openArticle(card.dataset.openNote));
    });
  }

  function render() {
    switch (state.view) {
      case "morning":
        viewEl.innerHTML = renderMorningReport();
        break;
      case "cardio":
        viewEl.innerHTML = renderCardioFeed();
        break;
      case "journals":
        viewEl.innerHTML = renderJournalsDirectory();
        break;
      case "reader-text":
        viewEl.innerHTML = renderReaderText();
        break;
      case "reader-pdf":
        viewEl.innerHTML = renderReaderPdf();
        break;
      case "access":
        viewEl.innerHTML = renderAccessCheck();
        break;
      case "reader-ai":
        viewEl.innerHTML = renderReaderAi();
        break;
      case "library":
        viewEl.innerHTML = renderLibrary();
        break;
      case "diary":
        viewEl.innerHTML = renderDiary();
        break;
      case "notes":
        viewEl.innerHTML = renderNotes();
        break;
      case "today":
      default:
        viewEl.innerHTML = renderToday();
        break;
    }
    renderChrome();
    bindViewEvents();
  }

  /* ---------------- Global Shell Events ---------------- */

  tabbarEl.querySelectorAll(".tab-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetTab = btn.dataset.tab;
      state.tab = targetTab;
      if (targetTab === "read") navigate("today", { tab: "read" });
      else navigate(targetTab, { tab: targetTab });
    });
  });

  readerToolbarEl.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tool = btn.dataset.tool;
      const article = DATA.articles[state.articleId] || DATA.articles.peptides;
      if (tool === "bookmark") {
        toggleBookmark(article.id);
      } else if (tool === "typography") {
        openSheet(`
          <div class="sheet-title"><span>Reading appearance</span><button class="sheet-close" id="close-sheet-btn">Done</button></div>
          <div class="aa-row">
            <button type="button" class="aa-btn" data-font-step="-0.08" style="font-size:14px;">A−</button>
            <button type="button" class="aa-btn" data-font-step="0" style="font-size:14px;font-family:var(--font-sans);">Reset</button>
            <button type="button" class="aa-btn" data-font-step="0.08" style="font-size:19px;">A+</button>
          </div>
          <div class="theme-swatches">
            <button type="button" class="theme-swatch ${state.readerTheme === "paper" ? "active" : ""}" data-theme="paper" style="background:#f9f6eb;color:#1b1912;">Paper</button>
            <button type="button" class="theme-swatch ${state.readerTheme === "white" ? "active" : ""}" data-theme="white" style="background:#ffffff;color:#1b1912;border-color:#ddd;">White</button>
            <button type="button" class="theme-swatch ${state.readerTheme === "sepia" ? "active" : ""}" data-theme="sepia" style="background:#efe5cf;color:#34291b;">Sepia</button>
            <button type="button" class="theme-swatch ${state.readerTheme === "night" ? "active" : ""}" data-theme="night" style="background:#171b19;color:#e5e0d4;">Night</button>
          </div>
        `);
      } else if (tool === "toc") {
        const sections = article.sections || [{ id: "top", title: "Overview" }];
        openSheet(`
          <div class="sheet-title"><span>Contents</span><button class="sheet-close" id="close-sheet-btn">Close</button></div>
          ${sections.map((s) => `<button type="button" class="toc-item" data-toc-id="${s.id}">${s.title}</button>`).join("")}
        `);
      } else if (tool === "notes") {
        navigate("notes", { tab: "notes" });
      } else if (tool === "comments") {
        showToast("2 peer commentaries attached");
      }
    });
  });

  sheetBackdropEl.addEventListener("click", closeSheet);
  sheetPanelEl.addEventListener("click", (e) => {
    if (e.target.id === "close-sheet-btn") closeSheet();
    const fontBtn = e.target.closest("[data-font-step]");
    if (fontBtn) {
      const step = Number(fontBtn.dataset.fontStep);
      state.fontScale = step === 0 ? 1 : Math.max(0.84, Math.min(1.24, +(state.fontScale + step).toFixed(2)));
      renderChrome();
    }
    const themeBtn = e.target.closest("[data-theme]");
    if (themeBtn) {
      state.readerTheme = themeBtn.dataset.theme;
      sheetPanelEl.querySelectorAll(".theme-swatch").forEach((s) => s.classList.toggle("active", s === themeBtn));
      renderChrome();
    }
    const pageBtn = e.target.closest("[data-set-page]");
    if (pageBtn) {
      const article = DATA.articles[state.articleId] || DATA.articles.peptides;
      article.currentPage = Number(pageBtn.dataset.setPage);
      closeSheet();
      render();
    }
    const tocBtn = e.target.closest("[data-toc-id]");
    if (tocBtn) {
      closeSheet();
      const target = document.getElementById(tocBtn.dataset.tocId);
      if (target) target.scrollIntoView({ behavior: "smooth" });
      else showToast(`Jumped to ${tocBtn.textContent}`);
    }
  });

  // Desktop quick screen switcher rail
  railNavEl.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const j = btn.dataset.jump;
      if (j === "reader-text") navigate("reader-text", { articleId: "peptides", readerMode: "text" });
      else if (j === "reader-pdf") navigate("reader-pdf", { articleId: "peptides", readerMode: "pdf" });
      else if (j === "access") navigate("access", { articleId: "deskilling", autoAdvance: false });
      else if (j === "reader-ai") navigate("reader-ai", { articleId: "deskilling", readerMode: "text" });
      else navigate(j, { tab: "read" });
    });
  });

  // Init
  hydrateIcons();
  render();
})();
