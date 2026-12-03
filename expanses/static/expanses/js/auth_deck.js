/* ==========================================================================
   DompetKu — 3D Stacked Card Deck Auth Controller
   ========================================================================== */

(() => {
    "use strict";

    const deck = document.getElementById("deck");
    const signinCard = document.getElementById("signinCard");
    const signupCard = document.getElementById("signupCard");
    const signinMain = document.getElementById("signinMain");
    const signupMain = document.getElementById("signupMain");
    const ghostCard = document.getElementById("ghostCard");
    const folioPills = document.querySelectorAll(".folio-pill");

    if (!deck || !signinCard || !signupCard || !signinMain || !signupMain) return;

    const signinVeil = signinCard.querySelector(".card-veil");
    const signupVeil = signupCard.querySelector(".card-veil");
    const loginUrl = deck.dataset.loginUrl || "/masuk/";
    const registerUrl = deck.dataset.registerUrl || "/daftar/";

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    const mobile = window.matchMedia("(max-width: 480px)");

    let mode = deck.dataset.initialMode === "signup" ? "signup" : "signin";
    let animating = false;
    let dragging = false;
    let rafId = null;
    let parRafId = null;
    let par = { tx: 0, ty: 0, x: 0, y: 0 };
    let pointerFine = fine.matches;

    function cancelAnim() {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (parRafId !== null) {
            cancelAnimationFrame(parRafId);
            parRafId = null;
        }
    }

    function syncDeckHeight() {
        const base = mobile.matches ? 590 : 620;
        const measure = (card, main) => {
            const cs = getComputedStyle(card);
            const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
            return Math.ceil(main.offsetHeight + pad + 4);
        };
        const needed = Math.max(base, measure(signinCard, signinMain), measure(signupCard, signupMain));
        deck.style.minHeight = needed + "px";
    }

    function vars(card, { x = 0, y = 0, z = 0, s = 1, rz = 0, ry = 0 } = {}) {
        card.style.setProperty("--ax", x.toFixed(2) + "px");
        card.style.setProperty("--ay", y.toFixed(2) + "px");
        card.style.setProperty("--az", z.toFixed(2) + "px");
        card.style.setProperty("--as", s.toFixed(4));
        card.style.setProperty("--arz", rz.toFixed(2) + "deg");
        card.style.setProperty("--ary", ry.toFixed(2) + "deg");
    }

    function ghost({ x = 0, y = 0, s = 1, rz = 0 } = {}) {
        if (!ghostCard) return;
        const b = mobile.matches
            ? { x: 13, y: 10, s: 0.952, rz: 1.8 }
            : { x: 18, y: 14, s: 0.948, rz: 2.1 };
        ghostCard.style.transform =
            `translate(${(b.x + x).toFixed(2)}px,${(b.y + y).toFixed(2)}px) ` +
            `scale(${(b.s * s).toFixed(4)}) rotate(${(b.rz + rz).toFixed(2)}deg)`;
    }

    function veil(card, main, { v = 0, o = 1 }) {
        const el = card.querySelector(".card-veil");
        if (el) el.style.opacity = v.toFixed(3);
        if (main) main.style.opacity = o.toFixed(3);
    }

    function syncVeilAccessibility(frontVeil, backVeil) {
        if (frontVeil) {
            frontVeil.disabled = true;
            frontVeil.tabIndex = -1;
            frontVeil.setAttribute("aria-hidden", "true");
        }
        if (backVeil) {
            backVeil.disabled = false;
            backVeil.tabIndex = 0;
            backVeil.removeAttribute("aria-hidden");
        }
    }

    function resetParallax({ immediate = false } = {}) {
        par.tx = 0;
        par.ty = 0;
        if (immediate || reduced.matches || !pointerFine) {
            if (parRafId !== null) {
                cancelAnimationFrame(parRafId);
                parRafId = null;
            }
            par.x = 0;
            par.y = 0;
        }
    }

    function syncUrlAndTitle(currentMode) {
        document.title = currentMode === "signup" ? "Daftar — DompetKu" : "Masuk — DompetKu";
        const targetPath = currentMode === "signup" ? registerUrl : loginUrl;
        if (window.location.pathname !== targetPath) {
            window.history.replaceState({}, "", targetPath);
        }
    }

    function rest() {
        const isSignin = mode === "signin";
        const f = isSignin ? signinCard : signupCard;
        const b = isSignin ? signupCard : signinCard;
        const fm = isSignin ? signinMain : signupMain;
        const bm = isSignin ? signupMain : signinMain;
        const fv = isSignin ? signinVeil : signupVeil;
        const bv = isSignin ? signupVeil : signinVeil;

        f.dataset.pos = "front";
        b.dataset.pos = "back";
        fm.inert = false;
        bm.inert = true;
        f.style.zIndex = "3";
        b.style.zIndex = "2";

        syncVeilAccessibility(fv, bv);

        const px = pointerFine && !reduced.matches ? par.x : 0;
        const py = pointerFine && !reduced.matches ? par.y : 0;

        vars(f, { x: px * 0.35, y: py * 0.35 });
        vars(b, { x: -px * 0.4, y: -py * 0.3 });
        ghost({ x: -px * 0.5, y: -py * 0.35 });
        veil(f, fm, { v: 0, o: 1 });
        veil(b, bm, { v: 1, o: 0.42 });
    }

    function pill(m) {
        folioPills.forEach((p) => {
            const active = p.dataset.switch === m;
            p.classList.toggle("is-active", active);
            p.setAttribute("aria-pressed", String(active));
        });
    }

    function easeOut(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    function easeInOut(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function focusActiveCard(main) {
        const target = main.querySelector("input:not([disabled]):not([type='hidden'])");
        if (target) target.focus({ preventScroll: true });
    }

    /* ── MAIN 3D SHUFFLE ANIMATION ─────────────────────────── */
    function shuffle(next, drag = { x: 0, y: 0, rz: 0, vx: 0 }) {
        if (animating || next === mode) return;
        cancelAnim();
        resetParallax({ immediate: true });
        animating = true;
        pill(next);

        const fCard = mode === "signin" ? signinCard : signupCard;
        const bCard = next === "signin" ? signinCard : signupCard;
        const fMain = mode === "signin" ? signinMain : signupMain;
        const bMain = next === "signin" ? signinMain : signupMain;

        if (reduced.matches) {
            mode = next;
            animating = false;
            rest();
            syncUrlAndTitle(mode);
            focusActiveCard(bMain);
            return;
        }

        const dur = 560;
        const t0 = performance.now();
        const dir =
            Math.abs(drag.vx || 0) > 0.25
                ? drag.vx > 0
                    ? 1
                    : -1
                : drag.x > 25
                ? 1
                : -1;
        const arcX = mobile.matches ? 110 * dir : 185 * dir;
        const ro = mobile.matches ? { x: 7, y: 6 } : { x: 10, y: 8 };
        let swapped = false;

        function frame(now) {
            const p = Math.min(1, (now - t0) / dur);
            const lP = Math.min(1, p / 0.19);
            const aP = p <= 0.19 ? 0 : Math.min(1, (p - 0.19) / 0.6);
            const sP = p <= 0.79 ? 0 : (p - 0.79) / 0.21;

            const lE = easeOut(lP);
            const aE = easeInOut(aP);
            const aBell = Math.sin(aP * Math.PI);
            const sBell = sP > 0 ? Math.sin(sP * Math.PI) : 0;

            if (aP >= 0.5 && !swapped) {
                swapped = true;
                fCard.style.zIndex = "2";
                bCard.style.zIndex = "3";
                fMain.inert = true;
                bMain.inert = false;
            }

            vars(fCard, {
                x: drag.x * (1 - aE) + ro.x * aE + arcX * aBell,
                y: drag.y * (1 - aE) + ro.y * aE - 8 * lE - 14 * aBell,
                z: 34 * lE * (1 - aE) - 22 * aE + 52 * aBell,
                s: 1 + 0.015 * lE * (1 - aE) - 0.027 * aE,
                rz: drag.rz * (1 - aE) + 1.2 * aE + dir * 16 * aBell,
                ry: -dir * 14 * aBell,
            });

            vars(bCard, {
                x: -ro.x * aE - arcX * 0.42 * aBell,
                y: -ro.y * aE + 6 * aBell + 2.5 * sBell,
                z: 22 * aE - 14 * aBell,
                s: 1 + 0.027 * aE + 0.006 * sBell,
                rz: -1.2 * aE - dir * 4 * aBell,
                ry: dir * 8 * aBell,
            });

            ghost({
                x: -3 * aBell,
                y: 2 * aBell,
                s: 1 + 0.008 * aBell,
                rz: dir * 0.8 * aBell,
            });
            veil(fCard, fMain, { v: aE, o: 1 - 0.58 * aE });
            veil(bCard, bMain, { v: 1 - aE, o: 0.42 + 0.58 * aE });

            if (p < 1) {
                rafId = requestAnimationFrame(frame);
            } else {
                rafId = null;
                mode = next;
                animating = false;
                rest();
                syncUrlAndTitle(mode);
                focusActiveCard(bMain);
            }
        }

        rafId = requestAnimationFrame(frame);
    }

    function springBack(card, start) {
        cancelAnim();
        resetParallax({ immediate: true });

        if (reduced.matches) {
            animating = false;
            rest();
            return;
        }

        animating = true;
        const t0 = performance.now();
        const dur = 240;

        function frame(now) {
            const p = Math.min(1, (now - t0) / dur);
            const e = easeOut(p);
            vars(card, {
                x: start.x * (1 - e),
                y: start.y * (1 - e) + Math.sin(p * Math.PI) * 2.5,
                s: 1 - Math.sin(p * Math.PI) * 0.006,
                rz: start.rz * (1 - e),
            });
            if (p < 1) {
                rafId = requestAnimationFrame(frame);
            } else {
                rafId = null;
                animating = false;
                rest();
            }
        }
        rafId = requestAnimationFrame(frame);
    }

    /* ── DRAG TO SHUFFLE ─────────────────────────────────── */
    [signinCard, signupCard].forEach((card) => {
        let pid = null;
        let sx = 0;
        let sy = 0;
        let dx = 0;
        let dy = 0;
        let startTime = 0;
        let locked = false;

        const clearDragState = () => {
            const activePid = pid;
            pid = null;
            dragging = false;
            locked = false;
            if (activePid !== null && card.hasPointerCapture && card.hasPointerCapture(activePid)) {
                try {
                    card.releasePointerCapture(activePid);
                } catch (_) {}
            }
        };

        const finishDrag = () => {
            if (!dragging) {
                clearDragState();
                return;
            }
            const elapsed = Math.max(16, performance.now() - startTime);
            const vx = dx / elapsed;
            const fdx = dx;
            const fdy = dy;
            const rz = Math.max(-14, Math.min(14, fdx * 0.055));
            clearDragState();

            if (Math.abs(fdx) > 80 || (Math.abs(vx) > 0.45 && Math.abs(fdx) > 30)) {
                shuffle(mode === "signin" ? "signup" : "signin", { x: fdx, y: fdy, rz, vx });
            } else if (Math.abs(fdx) > 2 || Math.abs(fdy) > 2) {
                springBack(card, { x: fdx, y: fdy, rz });
            } else {
                rest();
            }
        };

        card.addEventListener("pointerdown", (e) => {
            if (animating || card.dataset.pos !== "front") return;
            if (e.button !== 0 && e.pointerType === "mouse") return;
            if (e.target.closest("input, button, label, a")) return;
            pid = e.pointerId;
            sx = e.clientX;
            sy = e.clientY;
            dx = 0;
            dy = 0;
            startTime = performance.now();
            locked = false;
        });

        card.addEventListener("pointermove", (e) => {
            if (pid !== e.pointerId || animating || card.dataset.pos !== "front") return;
            const rx = e.clientX - sx;
            const ry = e.clientY - sy;
            if (!locked) {
                if (Math.hypot(rx, ry) < 8) return;
                if (Math.abs(ry) > Math.abs(rx)) {
                    clearDragState();
                    return;
                }
                locked = true;
                dragging = true;
                cancelAnim();
                resetParallax({ immediate: true });
                try {
                    card.setPointerCapture(pid);
                } catch (_) {}
            }
            dx = rx;
            dy = ry * 0.3;
            const pull = Math.min(1, Math.hypot(dx, dy) / 28);
            vars(card, {
                x: dx,
                y: dy,
                z: -4 + 32 * pull,
                s: 0.992 + 0.022 * pull,
                rz: Math.max(-14, Math.min(14, dx * 0.055)),
            });
        });

        card.addEventListener("pointerup", (e) => {
            if (pid === e.pointerId) finishDrag();
        });
        card.addEventListener("pointercancel", (e) => {
            if (pid === e.pointerId) finishDrag();
        });
        card.addEventListener("lostpointercapture", (e) => {
            if (pid === e.pointerId) finishDrag();
        });
    });

    /* Veil & Pill Switching */
    [signinVeil, signupVeil].forEach((veilBtn) => {
        if (!veilBtn) return;
        veilBtn.addEventListener("click", () => {
            const target = veilBtn.dataset.activate;
            if (!target || animating || dragging || target === mode) return;
            shuffle(target);
        });
    });

    document.querySelectorAll("[data-switch]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (btn.dataset.switch) shuffle(btn.dataset.switch);
        });
    });

    /* Subtle Pointer Parallax */
    function parTick() {
        if (parRafId !== null || animating || dragging || reduced.matches || !pointerFine) return;
        parRafId = requestAnimationFrame(() => {
            parRafId = null;
            if (animating || dragging || reduced.matches || !pointerFine) return;
            par.x += (par.tx - par.x) * 0.08;
            par.y += (par.ty - par.y) * 0.08;
            rest();
            if (Math.abs(par.tx - par.x) > 0.05 || Math.abs(par.ty - par.y) > 0.05) {
                parTick();
            } else {
                par.x = par.tx;
                par.y = par.ty;
                rest();
            }
        });
    }

    document.addEventListener("pointermove", (e) => {
        if (e.pointerType === "mouse" || e.pointerType === "pen") pointerFine = true;
        else if (e.pointerType === "touch") pointerFine = false;
        if (animating || dragging || reduced.matches || !pointerFine) return;
        const r = deck.getBoundingClientRect();
        if (!r.width || !r.height) return;
        par.tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 380)) * 5;
        par.ty = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 380)) * 3.5;
        parTick();
    });

    document.documentElement.addEventListener("pointerleave", () => {
        if (animating || dragging) return;
        resetParallax({ immediate: false });
        parTick();
    });

    window.addEventListener("blur", () => {
        if (animating || dragging) return;
        resetParallax({ immediate: true });
        rest();
    });

    window.addEventListener("resize", () => {
        resetParallax({ immediate: true });
        syncDeckHeight();
        if (!animating && !dragging) rest();
    });

    /* Password Eye Toggles */
    document.querySelectorAll(".toggle-pw").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetId = btn.dataset.target;
            const inp = targetId ? document.getElementById(targetId) : null;
            if (!inp) return;
            const show = inp.type === "password";
            inp.type = show ? "text" : "password";
            btn.setAttribute("aria-pressed", String(show));
            btn.setAttribute("aria-label", show ? "Sembunyikan password" : "Tampilkan password");
            const eyeOpen = btn.querySelector(".eye-open");
            const eyeClosed = btn.querySelector(".eye-closed");
            if (eyeOpen) eyeOpen.classList.toggle("is-hidden", show);
            if (eyeClosed) eyeClosed.classList.toggle("is-hidden", !show);
        });
    });

    /* Toast Dismiss */
    document.querySelectorAll(".auth-toast").forEach((toast) => {
        const closeBtn = toast.querySelector(".auth-toast-close");
        const dismiss = () => {
            toast.classList.add("toast-out");
            setTimeout(() => toast.remove(), 220);
        };
        if (closeBtn) closeBtn.addEventListener("click", dismiss);
        setTimeout(dismiss, 4200);
    });

    /* Init */
    pill(mode);
    syncDeckHeight();
    rest();
})();
