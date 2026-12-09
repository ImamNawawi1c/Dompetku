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

    // ---------- Interactive Filtering, Calendar Date Picker, Day Groups & Sorting ----------
    const BULAN_NAMES = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    const BULAN_SHORT = [
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
    ];
    const HARI_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

    const calMeta = (chartData && chartData.calendar) || {
        todayIso: "",
        yesterdayIso: "",
        selectedDate: "",
        periodMode: "month",
        periodKey: "",
        periodStart: "",
        periodEnd: "",
        dates: {},
    };

    let activeCategory = "all";
    let activeDate = calMeta.selectedDate || "";
    let searchQuery = "";
    let sortMode = "newest";

    const expenseListEl = document.getElementById("expenseList");
    const searchInput = document.getElementById("searchInput");
    const sortSelect = document.getElementById("sortSelect");
    const filterTabs = document.querySelectorAll("#filterPills .filter-tab");
    const catRows = document.querySelectorAll(".cat-row");
    const resetCatFilterBtn = document.getElementById("resetCatFilterBtn");
    const clearAllFiltersBtn = document.getElementById("clearAllFiltersBtn");
    const resetFiltersInlineBtn = document.getElementById("resetFiltersInlineBtn");
    const activeFiltersBar = document.getElementById("activeFiltersBar");
    const activeFiltersChips = document.getElementById("activeFiltersChips");
    const filterEmptyState = document.getElementById("filterEmptyState");
    const visibleCountEl = document.getElementById("visibleCount");
    const visibleTotalEl = document.getElementById("visibleTotal");

    // Calendar DOM refs
    const calendarAnchor = document.getElementById("calendarAnchor");
    const calendarTrigger = document.getElementById("calendarTrigger");
    const calendarTriggerLabel = document.getElementById("calendarTriggerLabel");
    const calendarPopover = document.getElementById("calendarPopover");
    const calPrevMonthBtn = document.getElementById("calPrevMonth");
    const calNextMonthBtn = document.getElementById("calNextMonth");
    const calMonthSelect = document.getElementById("calMonthSelect");
    const calYearSelect = document.getElementById("calYearSelect");
    const calDaysGrid = document.getElementById("calDaysGrid");
    const calHoverInfo = document.getElementById("calHoverInfo");
    const calPickTodayBtn = document.getElementById("calPickToday");
    const calPickYesterdayBtn = document.getElementById("calPickYesterday");
    const calClearDateBtn = document.getElementById("calClearDate");

    function formatIsoToIndo(iso) {
        if (!iso || iso.length !== 10) return iso || "";
        const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
        const dt = new Date(y, m - 1, d);
        if (Number.isNaN(dt.getTime())) return iso;
        return `${HARI_SHORT[dt.getDay()]}, ${d} ${BULAN_SHORT[m - 1]} ${y}`;
    }

    function isDateInLoadedPeriod(iso) {
        if (!iso) return true;
        if (calMeta.periodMode === "all") return true;
        if (!calMeta.periodStart || !calMeta.periodEnd) return true;
        return iso >= calMeta.periodStart && iso <= calMeta.periodEnd;
    }

    function syncUrlDateParam(iso) {
        const params = new URLSearchParams(window.location.search);
        if (iso) {
            params.set("date", iso);
        } else {
            params.delete("date");
        }
        const qs = params.toString();
        const nextUrl = window.location.pathname + (qs ? `?${qs}` : "");
        window.history.replaceState({}, "", nextUrl);
    }

    function updateCalendarTriggerUI() {
        if (!calendarTrigger || !calendarTriggerLabel) return;
        if (activeDate) {
            calendarTrigger.classList.add("has-date");
            calendarTriggerLabel.textContent = formatIsoToIndo(activeDate);
        } else {
            calendarTrigger.classList.remove("has-date");
            calendarTriggerLabel.textContent = "Pilih tanggal";
        }
    }

    function getCategoryLabelByCode(code) {
        const tab = document.querySelector(`#filterPills .filter-tab[data-category="${code}"]`);
        return tab ? tab.textContent.trim() : code;
    }

    function renderActiveFiltersBar() {
        if (!activeFiltersBar || !activeFiltersChips) return;
        activeFiltersChips.textContent = "";

        const chips = [];
        if (activeDate) {
            chips.push({
                label: `Tanggal: ${formatIsoToIndo(activeDate)}`,
                onRemove: () => {
                    activeDate = "";
                    syncUrlDateParam("");
                    renderCalendarGrid();
                    applyFiltersAndSort();
                },
            });
        }
        if (activeCategory !== "all") {
            chips.push({
                label: `Kategori: ${getCategoryLabelByCode(activeCategory)}`,
                onRemove: () => {
                    activeCategory = "all";
                    applyFiltersAndSort();
                },
            });
        }
        if (searchQuery.trim()) {
            chips.push({
                label: `Cari: "${searchQuery.trim()}"`,
                onRemove: () => {
                    searchQuery = "";
                    if (searchInput) searchInput.value = "";
                    applyFiltersAndSort();
                },
            });
        }

        chips.forEach((c) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "active-filter-chip";
            btn.textContent = `${c.label} ×`;
            btn.addEventListener("click", c.onRemove);
            activeFiltersChips.appendChild(btn);
        });

        activeFiltersBar.classList.toggle("hidden", chips.length === 0);
    }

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
        updateCalendarTriggerUI();
        renderActiveFiltersBar();
    }

    function applyFiltersAndSort() {
        syncCategoryUI();
        if (!expenseListEl) return;

        // Bersihkan header grup harian lama sebelum render ulang
        expenseListEl.querySelectorAll(".day-group-header").forEach((el) => el.remove());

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

        const visibleRows = [];
        const dayTotals = {};
        let shown = 0;
        let sumShown = 0;

        rows.forEach((row) => {
            const matchesCat = activeCategory === "all" || row.dataset.category === activeCategory;
            const matchesDate = !activeDate || row.dataset.date === activeDate;
            const matchesQuery = !q || (row.dataset.search || "").includes(q);
            const visible = matchesCat && matchesDate && matchesQuery;
            row.classList.toggle("hidden", !visible);
            if (visible) {
                const amt = parseInt(row.dataset.amount, 10) || 0;
                shown += 1;
                sumShown += amt;
                const dKey = row.dataset.date || "";
                dayTotals[dKey] = (dayTotals[dKey] || 0) + amt;
                visibleRows.push(row);
            }
        });

        // Susun ulang DOM + sisipkan header grup harian saat urut berdasarkan tanggal
        const groupByDate = sortMode === "newest" || sortMode === "oldest";
        let lastDate = null;

        rows.forEach((row) => {
            const isHidden = row.classList.contains("hidden");
            if (!isHidden && groupByDate) {
                const dKey = row.dataset.date || "";
                if (dKey !== lastDate) {
                    lastDate = dKey;
                    const header = document.createElement("div");
                    header.className = "day-group-header";

                    const left = document.createElement("span");
                    left.className = "day-group-title";
                    let labelText = row.dataset.dateDisplay || formatIsoToIndo(dKey);
                    if (row.dataset.isToday === "1") labelText += " · Hari ini";
                    else if (row.dataset.isYesterday === "1") labelText += " · Kemarin";
                    left.textContent = labelText;

                    const right = document.createElement("span");
                    right.className = "day-group-total mono";
                    right.textContent = formatRupiah(dayTotals[dKey] || 0);

                    header.appendChild(left);
                    header.appendChild(right);
                    expenseListEl.appendChild(header);
                }
            }
            expenseListEl.appendChild(row);
        });

        if (visibleCountEl) visibleCountEl.textContent = shown;
        if (visibleTotalEl) visibleTotalEl.textContent = formatRupiah(sumShown);
        if (filterEmptyState) {
            filterEmptyState.classList.toggle("hidden", shown > 0);
        }
    }

    // ---------- Interactive Calendar Popover Logic ----------
    const initCalIso = activeDate || calMeta.periodStart || calMeta.todayIso || new Date().toISOString().slice(0, 10);
    let calViewYear = parseInt(initCalIso.slice(0, 4), 10) || new Date().getFullYear();
    let calViewMonth = (parseInt(initCalIso.slice(5, 7), 10) || (new Date().getMonth() + 1)) - 1; // 0-indexed

    function initCalendarSelects() {
        if (!calMonthSelect || !calYearSelect) return;
        calMonthSelect.textContent = "";
        BULAN_NAMES.forEach((name, idx) => {
            const opt = document.createElement("option");
            opt.value = String(idx);
            opt.textContent = name;
            calMonthSelect.appendChild(opt);
        });

        const curYear = parseInt((calMeta.todayIso || "").slice(0, 4), 10) || new Date().getFullYear();
        let minYear = curYear - 2;
        let maxYear = curYear + 1;
        Object.keys(calMeta.dates || {}).forEach((iso) => {
            const y = parseInt(iso.slice(0, 4), 10);
            if (y && y < minYear) minYear = y;
            if (y && y > maxYear) maxYear = y;
        });

        calYearSelect.textContent = "";
        for (let y = minYear; y <= maxYear; y++) {
            const opt = document.createElement("option");
            opt.value = String(y);
            opt.textContent = String(y);
            calYearSelect.appendChild(opt);
        }
    }

    function selectCalendarDate(iso) {
        closeCalendarPopover();
        if (!iso) {
            activeDate = "";
            syncUrlDateParam("");
            renderCalendarGrid();
            applyFiltersAndSort();
            return;
        }

        if (isDateInLoadedPeriod(iso)) {
            activeDate = activeDate === iso ? "" : iso;
            syncUrlDateParam(activeDate);
            renderCalendarGrid();
            applyFiltersAndSort();
        } else {
            // Tanggal berada di bulan/periode lain → pindah ke bulan tanggal tersebut & filter langsung
            const monthPeriod = iso.slice(0, 7);
            window.location.href = `${window.location.pathname}?period=${encodeURIComponent(monthPeriod)}&date=${encodeURIComponent(iso)}#riwayat`;
        }
    }

    function renderCalendarGrid() {
        if (!calDaysGrid) return;
        if (calMonthSelect) calMonthSelect.value = String(calViewMonth);
        if (calYearSelect) calYearSelect.value = String(calViewYear);

        calDaysGrid.textContent = "";
        const firstDay = new Date(calViewYear, calViewMonth, 1);
        const startOffset = (firstDay.getDay() + 6) % 7; // Senin = 0, Minggu = 6
        const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
        const prevMonthDays = new Date(calViewYear, calViewMonth, 0).getDate();
        const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

        for (let i = 0; i < totalCells; i++) {
            let cellYear = calViewYear;
            let cellMonth = calViewMonth;
            let dayNum;
            let isOutside = false;

            if (i < startOffset) {
                isOutside = true;
                dayNum = prevMonthDays - startOffset + i + 1;
                cellMonth -= 1;
                if (cellMonth < 0) {
                    cellMonth = 11;
                    cellYear -= 1;
                }
            } else if (i >= startOffset + daysInMonth) {
                isOutside = true;
                dayNum = i - (startOffset + daysInMonth) + 1;
                cellMonth += 1;
                if (cellMonth > 11) {
                    cellMonth = 0;
                    cellYear += 1;
                }
            } else {
                dayNum = i - startOffset + 1;
            }

            const iso = `${cellYear}-${String(cellMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
            const dayInfo = (calMeta.dates || {})[iso];

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "cal-day";
            if (isOutside) btn.classList.add("is-outside");
            if (iso === calMeta.todayIso) btn.classList.add("is-today");
            if (iso === activeDate) btn.classList.add("is-selected");

            const numSpan = document.createElement("span");
            numSpan.textContent = String(dayNum);
            btn.appendChild(numSpan);

            if (dayInfo && dayInfo.count > 0) {
                const dot = document.createElement("span");
                dot.className = "cal-day-dot";
                btn.appendChild(dot);
                btn.title = `${formatIsoToIndo(iso)} · ${dayInfo.count} transaksi · ${formatRupiah(dayInfo.total)}`;
                btn.addEventListener("mouseenter", () => {
                    if (calHoverInfo) {
                        calHoverInfo.textContent = `${dayInfo.count} trx · ${formatRupiah(dayInfo.total)}`;
                    }
                });
                btn.addEventListener("mouseleave", () => {
                    if (calHoverInfo) calHoverInfo.textContent = "";
                });
            } else {
                btn.title = formatIsoToIndo(iso);
            }

            btn.addEventListener("click", () => selectCalendarDate(iso));
            calDaysGrid.appendChild(btn);
        }
    }

    function openCalendarPopover() {
        if (!calendarPopover || !calendarTrigger) return;
        renderCalendarGrid();
        calendarPopover.classList.remove("hidden");
        calendarTrigger.setAttribute("aria-expanded", "true");
    }

    function closeCalendarPopover() {
        if (!calendarPopover || !calendarTrigger) return;
        calendarPopover.classList.add("hidden");
        calendarTrigger.setAttribute("aria-expanded", "false");
        if (calHoverInfo) calHoverInfo.textContent = "";
    }

    if (calendarTrigger && calendarPopover) {
        initCalendarSelects();
        calendarTrigger.addEventListener("click", (e) => {
            e.stopPropagation();
            if (calendarPopover.classList.contains("hidden")) {
                openCalendarPopover();
            } else {
                closeCalendarPopover();
            }
        });

        document.addEventListener("click", (e) => {
            if (calendarAnchor && !calendarAnchor.contains(e.target)) {
                closeCalendarPopover();
            }
        });
    }

    if (calPrevMonthBtn) {
        calPrevMonthBtn.addEventListener("click", () => {
            calViewMonth -= 1;
            if (calViewMonth < 0) {
                calViewMonth = 11;
                calViewYear -= 1;
            }
            renderCalendarGrid();
        });
    }

    if (calNextMonthBtn) {
        calNextMonthBtn.addEventListener("click", () => {
            calViewMonth += 1;
            if (calViewMonth > 11) {
                calViewMonth = 0;
                calViewYear += 1;
            }
            renderCalendarGrid();
        });
    }

    if (calMonthSelect) {
        calMonthSelect.addEventListener("change", () => {
            calViewMonth = parseInt(calMonthSelect.value, 10);
            renderCalendarGrid();
        });
    }

    if (calYearSelect) {
        calYearSelect.addEventListener("change", () => {
            calViewYear = parseInt(calYearSelect.value, 10);
            renderCalendarGrid();
        });
    }

    if (calPickTodayBtn) {
        calPickTodayBtn.addEventListener("click", () => selectCalendarDate(calMeta.todayIso));
    }

    if (calPickYesterdayBtn) {
        calPickYesterdayBtn.addEventListener("click", () => selectCalendarDate(calMeta.yesterdayIso));
    }

    if (calClearDateBtn) {
        calClearDateBtn.addEventListener("click", () => selectCalendarDate(""));
    }

    function clearAllFilters() {
        activeCategory = "all";
        activeDate = "";
        searchQuery = "";
        if (searchInput) searchInput.value = "";
        syncUrlDateParam("");
        renderCalendarGrid();
        applyFiltersAndSort();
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
        clearAllFiltersBtn.addEventListener("click", clearAllFilters);
    }

    if (resetFiltersInlineBtn) {
        resetFiltersInlineBtn.addEventListener("click", clearAllFilters);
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

    // ---------- Workspace Slide Switcher (Kas Harian ↔ Hutang) ----------
    const mainEl = document.querySelector("main.main-content");
    let currentWorkspaceTab = (mainEl && mainEl.dataset.activeTab === "hutang") ? "hutang" : "kas";
    const workspaceTabs = document.querySelectorAll("[data-workspace-tab]");
    const workspacePanes = document.querySelectorAll("[data-workspace-pane]");

    function switchWorkspaceTab(tabName) {
        currentWorkspaceTab = tabName === "hutang" ? "hutang" : "kas";
        workspaceTabs.forEach((btn) => {
            const active = btn.dataset.workspaceTab === currentWorkspaceTab;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-selected", String(active));
        });
        workspacePanes.forEach((pane) => {
            pane.classList.toggle("active", pane.dataset.workspacePane === currentWorkspaceTab);
        });

        const params = new URLSearchParams(window.location.search);
        if (currentWorkspaceTab === "hutang") {
            params.set("tab", "hutang");
        } else {
            params.delete("tab");
        }
        const qs = params.toString();
        const nextUrl = window.location.pathname + (qs ? `?${qs}` : "");
        window.history.replaceState({}, "", nextUrl);

        if (currentWorkspaceTab === "kas") {
            renderTrendChart();
            animateProgressBars();
        }
    }

    workspaceTabs.forEach((btn) => {
        btn.addEventListener("click", () => switchWorkspaceTab(btn.dataset.workspaceTab));
    });

    // ---------- Debt List Filtering & Search ----------
    let activeDebtDir = "all";
    let activeDebtStatus = "unpaid";
    let debtSearchQuery = "";

    const debtListEl = document.getElementById("debtList");
    const debtDirTabs = document.querySelectorAll("[data-debt-dir]");
    const debtStatusSelect = document.getElementById("debtStatusSelect");
    const debtSearchInput = document.getElementById("debtSearchInput");
    const debtVisibleCountEl = document.getElementById("debtVisibleCount");
    const debtVisibleTotalEl = document.getElementById("debtVisibleTotal");
    const debtFilterEmptyEl = document.getElementById("debtFilterEmpty");
    const debtResetFilterBtn = document.getElementById("debtResetFilterBtn");

    function applyDebtFilters() {
        debtDirTabs.forEach((tab) => {
            tab.classList.toggle("active", tab.dataset.debtDir === activeDebtDir);
        });
        if (!debtListEl) return;

        const q = debtSearchQuery.trim().toLowerCase();
        const rows = Array.from(debtListEl.querySelectorAll(".debt-row"));
        let shown = 0;
        let sumShown = 0;

        rows.forEach((row) => {
            const matchesDir = activeDebtDir === "all" || row.dataset.direction === activeDebtDir;
            const isPaid = row.dataset.paid === "1";
            const matchesStatus =
                activeDebtStatus === "all" ||
                (activeDebtStatus === "paid" && isPaid) ||
                (activeDebtStatus === "unpaid" && !isPaid);
            const matchesQuery = !q || (row.dataset.search || "").includes(q);
            const visible = matchesDir && matchesStatus && matchesQuery;
            row.classList.toggle("hidden", !visible);
            if (visible) {
                shown += 1;
                sumShown += parseInt(row.dataset.amount, 10) || 0;
            }
        });

        if (debtVisibleCountEl) debtVisibleCountEl.textContent = shown;
        if (debtVisibleTotalEl) debtVisibleTotalEl.textContent = formatRupiah(sumShown);
        if (debtFilterEmptyEl) {
            debtFilterEmptyEl.classList.toggle("hidden", shown > 0);
        }
    }

    debtDirTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            activeDebtDir = tab.dataset.debtDir;
            applyDebtFilters();
        });
    });

    if (debtStatusSelect) {
        debtStatusSelect.addEventListener("change", (e) => {
            activeDebtStatus = e.target.value;
            applyDebtFilters();
        });
    }

    if (debtSearchInput) {
        debtSearchInput.addEventListener("input", (e) => {
            debtSearchQuery = e.target.value;
            applyDebtFilters();
        });
    }

    if (debtResetFilterBtn) {
        debtResetFilterBtn.addEventListener("click", () => {
            activeDebtDir = "all";
            activeDebtStatus = "all";
            debtSearchQuery = "";
            if (debtStatusSelect) debtStatusSelect.value = "all";
            if (debtSearchInput) debtSearchInput.value = "";
            applyDebtFilters();
        });
    }

    // ---------- Modals (Add / Edit / Wallet / Debt / Delete) ----------
    const expenseModal = document.getElementById("expenseModal");
    const walletModal = document.getElementById("walletModal");
    const debtModal = document.getElementById("debtModal");
    const debtSettleModal = document.getElementById("debtSettleModal");
    const deleteModal = document.getElementById("deleteModal");
    const expenseForm = document.getElementById("expenseForm");
    const debtForm = document.getElementById("debtForm");
    const debtSettleForm = document.getElementById("debtSettleForm");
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
    const debtPersonInput = document.getElementById("id_debt_person");
    const debtAmountInput = document.getElementById("id_debt_amount");
    const debtDateInput = document.getElementById("id_debt_date");
    const debtDueDateInput = document.getElementById("id_debt_due_date");
    const debtNoteInput = document.getElementById("id_debt_note");
    const debtSyncWrap = document.getElementById("debtSyncWrap");
    const debtSyncCheckbox = document.getElementById("id_debt_sync_wallet");
    const debtSyncHint = document.getElementById("debtSyncHint");
    const debtPersonLabel = document.getElementById("debtPersonLabel");

    function openModal(modal) {
        if (!modal) return;
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
    }

    function closeAllModals() {
        [expenseModal, walletModal, debtModal, debtSettleModal, deleteModal].forEach((m) => {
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

    function updateDebtDirectionCopy() {
        if (!debtForm) return;
        const checked = debtForm.querySelector('input[name="direction"]:checked');
        const dir = checked ? checked.value : "piutang";
        if (debtPersonLabel) {
            debtPersonLabel.textContent =
                dir === "piutang"
                    ? "Nama orang yang berhutang ke saya"
                    : "Nama orang tempat saya berhutang";
        }
        if (debtSyncHint) {
            debtSyncHint.textContent =
                dir === "piutang"
                    ? "Akan mencatat pengeluaran agar saldo berkurang saat uang dipinjamkan"
                    : "Akan mencatat uang masuk agar saldo bertambah dari pinjaman ini";
        }
    }

    if (debtForm) {
        debtForm.querySelectorAll('input[name="direction"]').forEach((r) => {
            r.addEventListener("change", updateDebtDirectionCopy);
        });
    }

    function openDebtCreateModal() {
        if (!debtForm) return;
        debtForm.action = debtForm.dataset.createUrl;
        const t = document.getElementById("debtModalTitle");
        const s = document.getElementById("debtModalSub");
        const b = document.getElementById("debtSubmitBtn");
        if (t) t.textContent = "Catat hutang";
        if (s) s.textContent = "Pilih apakah orang lain berhutang ke kamu atau sebaliknya";
        if (b) b.textContent = "Simpan catatan";

        if (debtPersonInput) debtPersonInput.value = "";
        if (debtAmountInput) debtAmountInput.value = "";
        if (debtDateInput) debtDateInput.value = debtForm.dataset.today || "";
        if (debtDueDateInput) debtDueDateInput.value = "";
        if (debtNoteInput) debtNoteInput.value = "";
        if (debtSyncWrap) debtSyncWrap.classList.remove("hidden");
        if (debtSyncCheckbox) debtSyncCheckbox.checked = false;

        const defaultDir = activeDebtDir === "hutang" ? "hutang" : "piutang";
        const dirRadio = debtForm.querySelector(`input[name="direction"][value="${defaultDir}"]`);
        if (dirRadio) dirRadio.checked = true;
        updateDebtDirectionCopy();

        openModal(debtModal);
        setTimeout(() => debtPersonInput && debtPersonInput.focus(), 80);
    }

    function openDebtEditModal(row, updateUrl) {
        if (!debtForm || !row) return;
        debtForm.action = updateUrl;
        const t = document.getElementById("debtModalTitle");
        const s = document.getElementById("debtModalSub");
        const b = document.getElementById("debtSubmitBtn");
        if (t) t.textContent = "Edit catatan hutang";
        if (s) s.textContent = "Perbarui detail hutang-piutang ini";
        if (b) b.textContent = "Simpan perubahan";

        const dirRadio = debtForm.querySelector(`input[name="direction"][value="${row.dataset.direction}"]`);
        if (dirRadio) dirRadio.checked = true;
        if (debtPersonInput) debtPersonInput.value = row.dataset.person || "";
        if (debtAmountInput) debtAmountInput.value = formatDigitsOnly(row.dataset.amount || "");
        if (debtDateInput) debtDateInput.value = row.dataset.date || "";
        if (debtDueDateInput) debtDueDateInput.value = row.dataset.dueDate || "";
        if (debtNoteInput) debtNoteInput.value = row.dataset.note || "";
        if (debtSyncWrap) debtSyncWrap.classList.add("hidden");
        if (debtSyncCheckbox) debtSyncCheckbox.checked = false;
        updateDebtDirectionCopy();

        openModal(debtModal);
        setTimeout(() => debtPersonInput && debtPersonInput.focus(), 80);
    }

    ["openAddBtn", "quickAddTodayBtn", "emptyAddBtn"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("click", openCreateModal);
    });

    ["openAddDebtBtn", "emptyAddDebtBtn"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("click", openDebtCreateModal);
    });

    const fabAddBtn = document.getElementById("fabAddBtn");
    if (fabAddBtn) {
        fabAddBtn.addEventListener("click", () => {
            if (currentWorkspaceTab === "hutang") {
                openDebtCreateModal();
            } else {
                openCreateModal();
            }
        });
    }

    document.querySelectorAll(".edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const row = btn.closest(".ledger-row");
            openEditModal(row, btn.dataset.updateUrl);
        });
    });

    document.querySelectorAll(".debt-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const row = btn.closest(".debt-row");
            openDebtEditModal(row, btn.dataset.updateUrl);
        });
    });

    document.querySelectorAll(".debt-settle-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (!debtSettleForm || !debtSettleModal) return;
            debtSettleForm.action = btn.dataset.settleUrl;
            const desc = document.getElementById("debtSettleDesc");
            const hint = document.getElementById("debtSettleSyncHint");
            const isPiutang = btn.dataset.direction === "piutang";
            if (desc) {
                desc.textContent = isPiutang
                    ? `Tandai hutang dari ${btn.dataset.person} (${btn.dataset.amount}) sudah dibayar lunas?`
                    : `Tandai hutang kamu ke ${btn.dataset.person} (${btn.dataset.amount}) sudah dibayar lunas?`;
            }
            if (hint) {
                hint.textContent = isPiutang
                    ? `Otomatis tambah Saldo Uang Saya Sekarang (+ ${btn.dataset.amount})`
                    : `Otomatis kurangi Saldo Uang Saya Sekarang (- ${btn.dataset.amount})`;
            }
            const cb = document.getElementById("id_settle_sync_wallet");
            if (cb) cb.checked = true;
            openModal(debtSettleModal);
        });
    });

    document.querySelectorAll(".delete-btn[data-delete-url]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (!deleteForm) return;
            deleteForm.action = btn.dataset.deleteUrl;
            const titleEl = document.getElementById("deleteModalTitle");
            if (titleEl) {
                titleEl.textContent = btn.dataset.deleteHeading || "Hapus pengeluaran";
            }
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

    [expenseModal, walletModal, debtModal, debtSettleModal, deleteModal].forEach((backdrop) => {
        if (!backdrop) return;
        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) closeAllModals();
        });
    });

    // ---------- Interactive Form Helpers ----------
    [amountInput, incomeAmountInput, targetBalanceInput, debtAmountInput].forEach((inp) => {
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
            closeCalendarPopover();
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
        applyFiltersAndSort();
        applyDebtFilters();
        handleShortcutAction();
    });

    window.addEventListener("load", () => {
        if (!trendChart) {
            renderTrendChart();
        }
    });
})();
