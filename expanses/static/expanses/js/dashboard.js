/* ==========================================================================
   DompetKu — Interactive Dashboard Controller (Unslop)
   ========================================================================== */

(function () {
    "use strict";

    // ---------- Helpers ----------
    function formatRupiah(num) {
        const val = Math.round(Number(num) || 0);
        const sign = val < 0 ? "-" : "";
        return sign + "Rp " + Math.abs(val).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    }

    function formatDigitsOnly(str) {
        const clean = String(str || "").replace(/\D/g, "");
        if (!clean) return "";
        return parseInt(clean, 10).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    }

    function parseFormattedNumber(str) {
        const clean = String(str || "").replace(/\D/g, "");
        return clean ? parseInt(clean, 10) : 0;
    }

    function isDarkTheme() {
        return document.documentElement.getAttribute("data-theme") === "dark";
    }

    // ---------- Parse Chart Data ----------
    const chartDataEl = document.getElementById("dompetku-chart-data");
    const chartData = chartDataEl ? JSON.parse(chartDataEl.textContent) : null;

    // ---------- Subtle Number Tween on Load ----------
    function animateCountUps() {
        const els = document.querySelectorAll("[data-countup]");
        els.forEach((el) => {
            const target = parseInt(el.dataset.countup, 10);
            if (!target || target === 0) return;

            const duration = 420;
            const start = performance.now();
            function tick(now) {
                const progress = Math.min((now - start) / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                el.textContent = formatRupiah(Math.round(target * eased));
                if (progress < 1) {
                    requestAnimationFrame(tick);
                } else {
                    el.textContent = formatRupiah(target);
                }
            }
            requestAnimationFrame(tick);
        });
    }

    // ---------- Transform-Only Progress Bars (scaleX) ----------
    function animateProgressBars() {
        requestAnimationFrame(() => {
            document.querySelectorAll(".meter-fill, .cat-bar-fill").forEach((bar) => {
                const pct = parseFloat(bar.dataset.pct || "0");
                const ratio = Math.max(0, Math.min(100, pct)) / 100;
                bar.style.transform = `scaleX(${ratio})`;
            });
        });
    }

    // ---------- Theme Switcher ----------
    let trendChart = null;
    let currentTrendRange = "7d";
    let currentChartType = "line";

    const themeToggle = document.getElementById("themeToggle");
    const metaThemeColor = document.getElementById("metaThemeColor");
    if (themeToggle) {
        themeToggle.addEventListener("click", () => {
            const next = isDarkTheme() ? "light" : "dark";
            document.documentElement.setAttribute("data-theme", next);
            localStorage.setItem("dompetku_theme", next);
            if (metaThemeColor) {
                metaThemeColor.setAttribute("content", next === "dark" ? "#11141c" : "#ffffff");
            }
            renderTrendChart();
        });
    }

    // ---------- Main Chart (Single Cobalt Accent, Mono Labels) ----------
    function getChartPalette() {
        const dark = isDarkTheme();
        return {
            grid: dark ? "rgba(238, 240, 245, 0.08)" : "rgba(17, 24, 39, 0.07)",
            tick: dark ? "#7a8296" : "#6b7487",
            tooltipBg: dark ? "#1a1e28" : "#111827",
            tooltipBorder: dark ? "rgba(238, 240, 245, 0.14)" : "rgba(17, 24, 39, 0.12)",
            accent: dark ? "#3b82f6" : "#1d4ed8",
            accentMuted: dark ? "rgba(59, 130, 246, 0.34)" : "rgba(29, 78, 216, 0.24)",
            areaTop: dark ? "rgba(59, 130, 246, 0.22)" : "rgba(29, 78, 216, 0.14)",
            areaBottom: dark ? "rgba(59, 130, 246, 0.0)" : "rgba(29, 78, 216, 0.0)",
            pointBorder: dark ? "#11141c" : "#ffffff",
        };
    }

    function renderTrendChart() {
        const canvas = document.getElementById("trendChart");
        if (!canvas || !chartData || typeof Chart === "undefined") return;

        const ctx = canvas.getContext("2d");
        const palette = getChartPalette();
        const dataset = currentTrendRange === "7d" ? chartData.trend7d : chartData.trendPeriod;

        const subtitleEl = document.getElementById("trendSubtitle");
        if (subtitleEl) {
            subtitleEl.textContent =
                currentTrendRange === "7d"
                    ? "Pergerakan pengeluaran 7 hari terakhir"
                    : `Ringkasan ${chartData.trendPeriod.title.toLowerCase()}`;
        }

        if (trendChart) {
            trendChart.destroy();
        }

        const isLine = currentChartType === "line";
        let bgFill;
        if (isLine) {
            const grad = ctx.createLinearGradient(0, 0, 0, 280);
            grad.addColorStop(0, palette.areaTop);
            grad.addColorStop(1, palette.areaBottom);
            bgFill = grad;
        } else {
            const maxVal = Math.max(...dataset.values, 0);
            bgFill = dataset.values.map((v) =>
                v > 0 && v === maxVal ? palette.accent : palette.accentMuted
            );
        }

        trendChart = new Chart(ctx, {
            type: currentChartType,
            data: {
                labels: dataset.labels,
                datasets: [
                    {
                        label: "Pengeluaran",
                        data: dataset.values,
                        backgroundColor: bgFill,
                        borderColor: palette.accent,
                        borderWidth: isLine ? 2 : 0,
                        borderRadius: isLine ? 0 : 4,
                        borderSkipped: false,
                        fill: isLine,
                        tension: 0.3,
                        pointRadius: isLine ? 3 : 0,
                        pointHoverRadius: 5,
                        pointBackgroundColor: palette.accent,
                        pointBorderColor: palette.pointBorder,
                        pointBorderWidth: 2,
                        maxBarThickness: 28,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: palette.tooltipBg,
                        borderColor: palette.tooltipBorder,
                        borderWidth: 1,
                        titleFont: { family: "IBM Plex Sans", weight: "500", size: 12 },
                        bodyFont: { family: "IBM Plex Mono", weight: "500", size: 13 },
                        padding: 10,
                        cornerRadius: 8,
                        displayColors: false,
                        callbacks: {
                            label: (context) => formatRupiah(context.parsed.y),
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: {
                            color: palette.tick,
                            font: { family: "IBM Plex Mono", size: 11, weight: "400" },
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 7,
                        },
                    },
                    y: {
                        beginAtZero: true,
                        border: { display: false },
                        grid: { color: palette.grid },
                        ticks: {
                            color: palette.tick,
                            font: { family: "IBM Plex Mono", size: 11, weight: "400" },
                            maxTicksLimit: 5,
                            callback: (val) => {
                                if (val >= 1000000) return "Rp " + (val / 1000000).toFixed(1) + "jt";
                                if (val >= 1000) return "Rp " + Math.round(val / 1000) + "rb";
                                return "Rp " + val;
                            },
                        },
                    },
                },
            },
        });
    }

    document.querySelectorAll("[data-trend-range]").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("[data-trend-range]").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            currentTrendRange = btn.dataset.trendRange;
            renderTrendChart();
        });
    });

    document.querySelectorAll("[data-chart-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("[data-chart-type]").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            currentChartType = btn.dataset.chartType;
            renderTrendChart();
        });
    });

    // ---------- Interactive Filtering, Search & Sorting ----------
    let activeCategory = "all";
    let searchQuery = "";
    let sortMode = "newest";

    const expenseListEl = document.getElementById("expenseList");
    const searchInput = document.getElementById("searchInput");
    const sortSelect = document.getElementById("sortSelect");
    const filterTabs = document.querySelectorAll("#filterPills .filter-tab");
    const catRows = document.querySelectorAll(".cat-row");
    const resetCatFilterBtn = document.getElementById("resetCatFilterBtn");
    const clearAllFiltersBtn = document.getElementById("clearAllFiltersBtn");
    const filterEmptyState = document.getElementById("filterEmptyState");
    const visibleCountEl = document.getElementById("visibleCount");
    const visibleTotalEl = document.getElementById("visibleTotal");

    function syncCategoryUI() {
        filterTabs.forEach((tab) => {
            tab.classList.toggle("active", tab.dataset.category === activeCategory);
        });

        catRows.forEach((row) => {
            row.classList.toggle("active", row.dataset.catCode === activeCategory);
        });

        if (resetCatFilterBtn) {
            resetCatFilterBtn.classList.toggle("hidden", activeCategory === "all");
        }
    }

    function applyFiltersAndSort() {
        syncCategoryUI();
        if (!expenseListEl) return;

        const rows = Array.from(expenseListEl.querySelectorAll(".ledger-row"));
        const q = searchQuery.trim().toLowerCase();

        rows.sort((a, b) => {
            const amountA = parseInt(a.dataset.amount, 10) || 0;
            const amountB = parseInt(b.dataset.amount, 10) || 0;
            const dateA = a.dataset.date || "";
            const dateB = b.dataset.date || "";
            const idA = parseInt(a.dataset.id, 10) || 0;
            const idB = parseInt(b.dataset.id, 10) || 0;

            if (sortMode === "highest") return amountB - amountA || idB - idA;
            if (sortMode === "lowest") return amountA - amountB || idB - idA;
            if (sortMode === "oldest") return dateA.localeCompare(dateB) || idA - idB;
            return dateB.localeCompare(dateA) || idB - idA;
        });

        let shown = 0;
        let sumShown = 0;

        rows.forEach((row) => {
            expenseListEl.appendChild(row);
            const matchesCat = activeCategory === "all" || row.dataset.category === activeCategory;
            const matchesQuery = !q || (row.dataset.search || "").includes(q);
            const visible = matchesCat && matchesQuery;
            row.classList.toggle("hidden", !visible);
            if (visible) {
                shown += 1;
                sumShown += parseInt(row.dataset.amount, 10) || 0;
            }
        });

        if (visibleCountEl) visibleCountEl.textContent = shown;
        if (visibleTotalEl) visibleTotalEl.textContent = formatRupiah(sumShown);
        if (filterEmptyState) {
            filterEmptyState.classList.toggle("hidden", shown > 0);
        }
    }

    function toggleCategoryFilter(catCode) {
        activeCategory = activeCategory === catCode ? "all" : catCode;
        applyFiltersAndSort();
    }

    filterTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            activeCategory = tab.dataset.category;
            applyFiltersAndSort();
        });
    });

    catRows.forEach((row) => {
        row.addEventListener("click", () => {
            toggleCategoryFilter(row.dataset.catCode);
        });
    });

    document.querySelectorAll("[data-filter-category]").forEach((card) => {
        card.addEventListener("click", () => {
            toggleCategoryFilter(card.dataset.filterCategory);
            if (expenseListEl) {
                expenseListEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
        });
    });

    if (resetCatFilterBtn) {
        resetCatFilterBtn.addEventListener("click", () => {
            activeCategory = "all";
            applyFiltersAndSort();
        });
    }

    if (clearAllFiltersBtn) {
        clearAllFiltersBtn.addEventListener("click", () => {
            activeCategory = "all";
            searchQuery = "";
            if (searchInput) searchInput.value = "";
            applyFiltersAndSort();
        });
    }

    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            searchQuery = e.target.value;
            applyFiltersAndSort();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener("change", (e) => {
            sortMode = e.target.value;
            applyFiltersAndSort();
        });
    }

    // ---------- Modals (Add / Edit / Wallet / Delete) ----------
    const expenseModal = document.getElementById("expenseModal");
    const walletModal = document.getElementById("walletModal");
    const deleteModal = document.getElementById("deleteModal");
    const expenseForm = document.getElementById("expenseForm");
    const deleteForm = document.getElementById("deleteForm");
    const modalTitle = document.getElementById("expenseModalTitle");
    const modalSub = document.getElementById("expenseModalSub");
    const submitBtn = document.getElementById("expenseSubmitBtn");
    const titleInput = document.getElementById("id_title");
    const amountInput = document.getElementById("id_amount");
    const dateInput = document.getElementById("id_date");
    const noteInput = document.getElementById("id_note");
    const incomeAmountInput = document.getElementById("id_income_amount");
    const targetBalanceInput = document.getElementById("id_target_balance");

    function openModal(modal) {
        if (!modal) return;
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
    }

    function closeAllModals() {
        [expenseModal, walletModal, deleteModal].forEach((m) => {
            if (!m) return;
            m.classList.remove("open");
            m.setAttribute("aria-hidden", "true");
        });
        document.body.style.overflow = "";
    }

    function switchWalletTab(tabName) {
        document.querySelectorAll("[data-wallet-tab]").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.walletTab === tabName);
        });
        document.querySelectorAll("[data-wallet-pane]").forEach((pane) => {
            pane.classList.toggle("active", pane.dataset.walletPane === tabName);
        });
        if (tabName === "add" && incomeAmountInput) {
            setTimeout(() => incomeAmountInput.focus(), 60);
        } else if (tabName === "adjust" && targetBalanceInput) {
            setTimeout(() => targetBalanceInput.focus(), 60);
        }
    }

    function openWalletModal(initialTab) {
        if (!walletModal) return;
        switchWalletTab(initialTab || "add");
        openModal(walletModal);
    }

    document.querySelectorAll("[data-open-wallet]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openWalletModal(btn.dataset.openWallet);
        });
    });

    document.querySelectorAll("[data-wallet-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            switchWalletTab(btn.dataset.walletTab);
        });
    });

    // Wallet History Filter (Semua / Uang masuk / Pengeluaran)
    const historyFilterBtns = document.querySelectorAll("[data-history-filter]");
    const walletHistoryList = document.getElementById("walletHistoryList");
    const walletHistoryEmpty = document.getElementById("walletHistoryEmpty");
    historyFilterBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            const filter = btn.dataset.historyFilter;
            historyFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
            if (!walletHistoryList) return;
            let visibleCount = 0;
            walletHistoryList.querySelectorAll(".mutasi-row").forEach((row) => {
                const match = filter === "all" || row.dataset.historyType === filter;
                row.classList.toggle("hidden", !match);
                if (match) visibleCount += 1;
            });
            if (walletHistoryEmpty) {
                walletHistoryEmpty.classList.toggle("hidden", visibleCount > 0);
            }
        });
    });

    function openCreateModal() {
        if (!expenseForm) return;
        expenseForm.action = expenseForm.dataset.createUrl;
        modalTitle.textContent = "Catat pengeluaran";
        modalSub.textContent = "Detail transaksi harian";
        submitBtn.textContent = "Simpan pengeluaran";

        titleInput.value = "";
        amountInput.value = "";
        dateInput.value = expenseForm.dataset.today || "";
        noteInput.value = "";

        const firstRadio = expenseForm.querySelector('input[name="category"]');
        if (firstRadio) firstRadio.checked = true;

        openModal(expenseModal);
        setTimeout(() => titleInput.focus(), 80);
    }

    function openEditModal(row, updateUrl) {
        if (!expenseForm || !row) return;
        expenseForm.action = updateUrl;
        modalTitle.textContent = "Edit pengeluaran";
        modalSub.textContent = "Perbarui detail transaksi ini";
        submitBtn.textContent = "Simpan perubahan";

        titleInput.value = row.dataset.title || "";
        amountInput.value = formatDigitsOnly(row.dataset.amount || "");
        dateInput.value = row.dataset.date || "";
        noteInput.value = row.dataset.note || "";

        const catRadio = expenseForm.querySelector(`input[name="category"][value="${row.dataset.category}"]`);
        if (catRadio) catRadio.checked = true;

        openModal(expenseModal);
        setTimeout(() => titleInput.focus(), 80);
    }

    ["openAddBtn", "quickAddTodayBtn", "emptyAddBtn", "fabAddBtn"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("click", openCreateModal);
    });

    document.querySelectorAll(".edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const row = btn.closest(".ledger-row");
            openEditModal(row, btn.dataset.updateUrl);
        });
    });

    document.querySelectorAll(".delete-btn[data-delete-url]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (!deleteForm) return;
            deleteForm.action = btn.dataset.deleteUrl;
            const desc = document.getElementById("deleteModalDesc");
            if (desc) {
                desc.textContent = "Catatan ";
                const strong = document.createElement("strong");
                strong.textContent = btn.dataset.title || "";
                desc.appendChild(strong);
                desc.appendChild(
                    document.createTextNode(` (${btn.dataset.amount || ""}) akan dihapus permanen.`)
                );
            }
            openModal(deleteModal);
        });
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", closeAllModals);
    });

    [expenseModal, walletModal, deleteModal].forEach((backdrop) => {
        if (!backdrop) return;
        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) closeAllModals();
        });
    });

    // ---------- Interactive Form Helpers ----------
    [amountInput, incomeAmountInput, targetBalanceInput].forEach((inp) => {
        if (!inp) return;
        inp.addEventListener("input", () => {
            inp.value = formatDigitsOnly(inp.value);
        });
    });

    document.querySelectorAll("[data-add-amount]").forEach((chip) => {
        chip.addEventListener("click", () => {
            const add = parseInt(chip.dataset.addAmount, 10) || 0;
            const current = parseFormattedNumber(amountInput.value);
            amountInput.value = formatDigitsOnly(current + add);
            amountInput.focus();
        });
    });

    document.querySelectorAll("[data-set-target][data-add-val]").forEach((chip) => {
        chip.addEventListener("click", () => {
            const targetEl = document.getElementById(chip.dataset.setTarget);
            if (!targetEl) return;
            const add = parseInt(chip.dataset.addVal, 10) || 0;
            const current = parseFormattedNumber(targetEl.value);
            targetEl.value = formatDigitsOnly(current + add);
            targetEl.focus();
        });
    });

    document.querySelectorAll("[data-set-exact][data-val]").forEach((chip) => {
        chip.addEventListener("click", () => {
            const targetEl = document.getElementById(chip.dataset.setExact);
            if (!targetEl) return;
            targetEl.value = formatDigitsOnly(chip.dataset.val);
            targetEl.focus();
        });
    });

    document.querySelectorAll("[data-clear-target]").forEach((chip) => {
        chip.addEventListener("click", () => {
            const targetEl = document.getElementById(chip.dataset.clearTarget);
            if (!targetEl) return;
            targetEl.value = "";
            targetEl.focus();
        });
    });

    const resetAmountBtn = document.querySelector("[data-reset-amount]");
    if (resetAmountBtn && amountInput) {
        resetAmountBtn.addEventListener("click", () => {
            amountInput.value = "";
            amountInput.focus();
        });
    }

    document.querySelectorAll("[data-set-date]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (dateInput) dateInput.value = btn.dataset.setDate;
        });
    });

    document.querySelectorAll("[data-date-target][data-date-val]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetEl = document.getElementById(btn.dataset.dateTarget);
            if (targetEl) targetEl.value = btn.dataset.dateVal;
        });
    });

    // ---------- Keyboard Shortcuts ----------
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeAllModals();
            return;
        }

        const tag = (e.target.tagName || "").toLowerCase();
        const isTyping = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;
        if (isTyping) return;

        if (e.key === "n" || e.key === "N") {
            e.preventDefault();
            openCreateModal();
        } else if (e.key === "u" || e.key === "U") {
            e.preventDefault();
            openWalletModal("add");
        } else if (e.key === "/" && searchInput) {
            e.preventDefault();
            searchInput.focus();
        }
    });

    // ---------- Toast Auto-Dismiss ----------
    document.querySelectorAll(".toast").forEach((toast) => {
        const closeBtn = toast.querySelector(".toast-close");
        const dismiss = () => {
            toast.classList.add("toast-out");
            setTimeout(() => toast.remove(), 220);
        };
        if (closeBtn) closeBtn.addEventListener("click", dismiss);
        setTimeout(dismiss, 4200);
    });

    // ---------- PWA Service Worker, Install Prompt & App Shortcuts ----------
    let deferredInstallPrompt = null;
    const pwaInstallBtn = document.getElementById("pwaInstallBtn");

    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("/sw.js").catch(() => {
                // Service worker butuh HTTPS atau localhost; diabaikan saat diakses lewat HTTP LAN
            });
        });
    }

    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (pwaInstallBtn) pwaInstallBtn.classList.remove("hidden");
    });

    if (pwaInstallBtn) {
        pwaInstallBtn.addEventListener("click", async () => {
            if (!deferredInstallPrompt) return;
            deferredInstallPrompt.prompt();
            await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            pwaInstallBtn.classList.add("hidden");
        });
    }

    window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        if (pwaInstallBtn) pwaInstallBtn.classList.add("hidden");
    });

    function handleShortcutAction() {
        const params = new URLSearchParams(window.location.search);
        const action = params.get("action");
        if (!action) return;
        if (action === "add") {
            openCreateModal();
        } else if (action === "wallet") {
            openWalletModal("add");
        }
        params.delete("action");
        const cleanQuery = params.toString();
        const nextUrl = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : "");
        window.history.replaceState({}, "", nextUrl);
    }

    // ---------- Boot ----------
    window.addEventListener("DOMContentLoaded", () => {
        animateCountUps();
        animateProgressBars();
        renderTrendChart();
        handleShortcutAction();
    });

    window.addEventListener("load", () => {
        if (!trendChart) {
            renderTrendChart();
        }
    });
})();
