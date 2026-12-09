import calendar
from datetime import date, timedelta
from urllib.parse import urlencode

from django.contrib import messages
from django.contrib.auth import get_user_model, login, logout
from django.contrib.auth.decorators import login_required, user_passes_test
from django.db.models import Count, Sum
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_GET, require_POST

from .forms import BalanceAdjustForm, DebtForm, ExpenseForm, IncomeForm, LoginForm, RegisterForm
from .models import Debt, Expense, Income
from .utils import format_rupiah

BULAN_ID = [
    "",
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
]

BULAN_SHORT_ID = [
    "",
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
]

HARI_SHORT_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]

CATEGORY_META = {
    Expense.Category.MAKANAN: {
        "color": "#2563EB",
        "soft": "rgba(37, 99, 235, 0.12)",
        "icon": "utensils",
    },
    Expense.Category.TRANSPORTASI: {
        "color": "#0284C7",
        "soft": "rgba(2, 132, 199, 0.12)",
        "icon": "car",
    },
    Expense.Category.KULIAH: {
        "color": "#4F46E5",
        "soft": "rgba(79, 70, 229, 0.12)",
        "icon": "book",
    },
    Expense.Category.HIBURAN: {
        "color": "#0EA5E9",
        "soft": "rgba(14, 165, 233, 0.14)",
        "icon": "sparkles",
    },
    Expense.Category.LAINNYA: {
        "color": "#64748B",
        "soft": "rgba(100, 116, 139, 0.12)",
        "icon": "tag",
    },
}


def _week_bounds(target_date: date):
    """Kembalikan (Senin, Minggu) untuk minggu yang memuat target_date."""
    monday = target_date - timedelta(days=target_date.weekday())
    sunday = monday + timedelta(days=6)
    return monday, sunday


def _parse_iso_date(raw_date: str):
    """Parse string 'YYYY-MM-DD' menjadi objek date, atau None jika tidak valid."""
    if not raw_date or len(raw_date) != 10:
        return None
    parts = raw_date.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return None
    try:
        y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
        if 2000 <= y <= 2100:
            return date(y, m, d)
    except ValueError:
        return None
    return None


def _parse_period(raw_period: str, today: date):
    """Parse query param 'period': 'all', 'week', 'week-YYYY-MM-DD', atau 'YYYY-MM'."""
    if raw_period == "all":
        return "all", "all", None, None, None, None

    if raw_period == "week":
        week_start, week_end = _week_bounds(today)
        return (
            "week",
            f"week-{week_start.strftime('%Y-%m-%d')}",
            week_start.year,
            week_start.month,
            week_start,
            week_end,
        )

    if raw_period and raw_period.startswith("week-"):
        parsed = _parse_iso_date(raw_period[5:])
        if parsed:
            week_start, week_end = _week_bounds(parsed)
            return (
                "week",
                f"week-{week_start.strftime('%Y-%m-%d')}",
                week_start.year,
                week_start.month,
                week_start,
                week_end,
            )

    if raw_period and len(raw_period) == 7 and "-" in raw_period:
        parts = raw_period.split("-", 1)
        if parts[0].isdigit() and parts[1].isdigit():
            year, month = int(parts[0]), int(parts[1])
            if 2000 <= year <= 2100 and 1 <= month <= 12:
                return "month", f"{year:04d}-{month:02d}", year, month, None, None

    return "month", f"{today.year:04d}-{today.month:02d}", today.year, today.month, None, None


def _format_week_range(week_start: date, week_end: date):
    """Format rentang minggu menjadi (label_penuh, judul_utama, judul_tahun)."""
    if week_start.year == week_end.year:
        if week_start.month == week_end.month:
            primary = f"{week_start.day} – {week_end.day} {BULAN_SHORT_ID[week_end.month]}"
        else:
            primary = (
                f"{week_start.day} {BULAN_SHORT_ID[week_start.month]}"
                f" – {week_end.day} {BULAN_SHORT_ID[week_end.month]}"
            )
        secondary = str(week_end.year)
        return f"{primary} {secondary}", primary, secondary

    full = (
        f"{week_start.day} {BULAN_SHORT_ID[week_start.month]} {week_start.year}"
        f" – {week_end.day} {BULAN_SHORT_ID[week_end.month]} {week_end.year}"
    )
    return full, full, ""


def _shift_month(year: int, month: int, delta: int):
    total_months = year * 12 + (month - 1) + delta
    new_year, new_month_zero = divmod(total_months, 12)
    return new_year, new_month_zero + 1


def _dashboard_redirect(period: str, tab: str = ""):
    base_url = reverse("expanses:dashboard")
    params = {}
    if period:
        params["period"] = period
    if tab == "hutang":
        params["tab"] = "hutang"
    if params:
        return redirect(f"{base_url}?{urlencode(params)}")
    return redirect(base_url)


def login_view(request):
    if request.user.is_authenticated:
        return redirect("expanses:dashboard")

    next_url = request.POST.get("next") or request.GET.get("next") or ""
    login_form = LoginForm(request, data=request.POST or None)

    if request.method == "POST" and login_form.is_valid():
        user = login_form.get_user()
        login(request, user)
        if not request.POST.get("remember_me"):
            request.session.set_expiry(0)
        display_name = user.first_name or user.username
        messages.success(request, f"Masuk sebagai {display_name}.")
        if next_url and url_has_allowed_host_and_scheme(
            url=next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("expanses:dashboard")

    return render(
        request,
        "expanses/auth_deck.html",
        {
            "initial_mode": "signin",
            "login_form": login_form,
            "register_form": RegisterForm(),
            "next": next_url,
        },
    )


def register_view(request):
    if request.user.is_authenticated:
        return redirect("expanses:dashboard")

    register_form = RegisterForm(request.POST or None)
    if request.method == "POST" and register_form.is_valid():
        user = register_form.save()
        login(request, user)
        display_name = user.first_name or user.username
        messages.success(request, f"Akun {display_name} berhasil dibuat.")
        return redirect("expanses:dashboard")

    return render(
        request,
        "expanses/auth_deck.html",
        {
            "initial_mode": "signup",
            "login_form": LoginForm(request),
            "register_form": register_form,
            "next": "",
        },
    )


@require_POST
def logout_view(request):
    logout(request)
    messages.info(request, "Kamu sudah keluar dari DompetKu.")
    return redirect("expanses:login")


@login_required
def dashboard(request):
    user = request.user
    user_expenses = Expense.objects.filter(user=user)
    user_incomes = Income.objects.filter(user=user)

    today = timezone.localdate()
    yesterday = today - timedelta(days=1)
    period_param = request.GET.get("period", "")
    period_mode, period_key, selected_year, selected_month, week_start, week_end = _parse_period(
        period_param, today
    )
    is_all_time = period_mode == "all"
    is_week_mode = period_mode == "week"
    current_month_key = f"{today.year:04d}-{today.month:02d}"
    curr_week_start, _ = _week_bounds(today)
    current_week_key = f"week-{curr_week_start.strftime('%Y-%m-%d')}"

    selected_date_obj = _parse_iso_date(request.GET.get("date", ""))
    selected_date_iso = selected_date_obj.strftime("%Y-%m-%d") if selected_date_obj else ""

    # Ringkasan Saldo / Uang Saya Sekarang (kumulatif per user)
    total_income_all = user_incomes.aggregate(total=Sum("amount"))["total"] or 0
    total_expense_all = user_expenses.aggregate(total=Sum("amount"))["total"] or 0
    has_wallet_entries = user_incomes.exists()
    current_balance = total_income_all - total_expense_all

    if total_income_all > 0:
        balance_remaining_pct = round(
            max(0.0, min(100.0, (current_balance / total_income_all) * 100)), 1
        )
    else:
        balance_remaining_pct = 0.0

    if not has_wallet_entries and current_balance <= 0:
        balance_status = "unset"
        balance_status_label = "Belum diatur"
    elif current_balance < 0:
        balance_status = "negative"
        balance_status_label = "Melebihi saldo"
    elif current_balance == 0:
        balance_status = "empty"
        balance_status_label = "Saldo habis"
    elif balance_remaining_pct <= 25:
        balance_status = "low"
        balance_status_label = "Saldo menipis"
    else:
        balance_status = "healthy"
        balance_status_label = "Saldo aman"

    income_entries = list(user_incomes[:30])
    income_count = user_incomes.count()
    total_expense_count = user_expenses.count()
    recent_expenses_all = list(user_expenses[:30])

    wallet_history = []
    for inc in income_entries:
        wallet_history.append(
            {
                "id": inc.id,
                "entry_type": "income",
                "title": inc.title,
                "subtitle": inc.get_kind_display(),
                "date": inc.date,
                "date_display": f"{inc.date.day} {BULAN_SHORT_ID[inc.date.month]} {inc.date.year}",
                "note": inc.note or "",
                "amount": inc.amount,
                "amount_rupiah": inc.amount_rupiah,
                "is_positive": inc.amount >= 0,
                "delete_url": reverse("expanses:income_delete", args=[inc.id]),
            }
        )
    for exp in recent_expenses_all:
        wallet_history.append(
            {
                "id": exp.id,
                "entry_type": "expense",
                "title": exp.title,
                "subtitle": exp.get_category_display(),
                "date": exp.date,
                "date_display": f"{exp.date.day} {BULAN_SHORT_ID[exp.date.month]} {exp.date.year}",
                "note": exp.note or "",
                "amount": -exp.amount,
                "amount_rupiah": exp.amount_rupiah,
                "is_positive": False,
                "delete_url": reverse("expanses:expense_delete", args=[exp.id]),
            }
        )

    wallet_history.sort(key=lambda item: (item["date"], item["id"]), reverse=True)
    wallet_history = wallet_history[:40]
    wallet_history_count = income_count + total_expense_count

    # Ringkasan Hari Ini (selalu real-time berdasarkan tanggal hari ini)
    today_qs = user_expenses.filter(date=today)
    today_agg = today_qs.aggregate(total=Sum("amount"), count=Count("id"))
    today_total = today_agg["total"] or 0
    today_count = today_agg["count"] or 0

    # Query periode terpilih
    if is_all_time:
        period_qs = user_expenses
        period_label = "Semua waktu"
        period_title_primary = "Semua waktu"
        period_title_secondary = ""
        period_compare_label = ""
        prev_period_key = current_month_key
        next_period_key = current_month_key
        prev_period_total = None
        month_change_pct = None
        period_start_iso = ""
        period_end_iso = ""
    elif is_week_mode:
        period_qs = user_expenses.filter(date__gte=week_start, date__lte=week_end)
        period_label, period_title_primary, period_title_secondary = _format_week_range(
            week_start, week_end
        )
        period_compare_label = "vs minggu lalu"
        prev_ws = week_start - timedelta(days=7)
        prev_we = week_end - timedelta(days=7)
        next_ws = week_start + timedelta(days=7)
        prev_period_key = f"week-{prev_ws.strftime('%Y-%m-%d')}"
        next_period_key = f"week-{next_ws.strftime('%Y-%m-%d')}"
        prev_period_total = (
            user_expenses.filter(date__gte=prev_ws, date__lte=prev_we).aggregate(
                total=Sum("amount")
            )["total"]
            or 0
        )
        period_start_iso = week_start.strftime("%Y-%m-%d")
        period_end_iso = week_end.strftime("%Y-%m-%d")
    else:
        period_qs = user_expenses.filter(
            date__year=selected_year,
            date__month=selected_month,
        )
        period_label = f"{BULAN_ID[selected_month]} {selected_year}"
        period_title_primary = BULAN_ID[selected_month]
        period_title_secondary = str(selected_year)
        period_compare_label = "vs bulan lalu"
        prev_y, prev_m = _shift_month(selected_year, selected_month, -1)
        next_y, next_m = _shift_month(selected_year, selected_month, 1)
        prev_period_key = f"{prev_y:04d}-{prev_m:02d}"
        next_period_key = f"{next_y:04d}-{next_m:02d}"

        prev_period_total = (
            user_expenses.filter(date__year=prev_y, date__month=prev_m).aggregate(
                total=Sum("amount")
            )["total"]
            or 0
        )
        days_in_sel = calendar.monthrange(selected_year, selected_month)[1]
        period_start_iso = f"{selected_year:04d}-{selected_month:02d}-01"
        period_end_iso = f"{selected_year:04d}-{selected_month:02d}-{days_in_sel:02d}"

    period_agg = period_qs.aggregate(total=Sum("amount"), count=Count("id"))
    period_total = period_agg["total"] or 0
    period_count = period_agg["count"] or 0

    if not is_all_time:
        if prev_period_total > 0:
            month_change_pct = round(
                ((period_total - prev_period_total) / prev_period_total) * 100, 1
            )
        elif period_total > 0:
            month_change_pct = 100.0
        else:
            month_change_pct = 0.0

        if is_week_mode:
            if week_start <= today <= week_end:
                elapsed_days = max(today.weekday() + 1, 1)
            else:
                elapsed_days = 7
        else:
            days_in_month = calendar.monthrange(selected_year, selected_month)[1]
            if selected_year == today.year and selected_month == today.month:
                elapsed_days = max(today.day, 1)
            else:
                elapsed_days = days_in_month
        daily_avg = round(period_total / elapsed_days) if period_total else 0
    else:
        active_days = period_qs.values("date").distinct().count()
        daily_avg = round(period_total / active_days) if active_days else 0

    # Breakdown per kategori
    raw_cat = {
        row["category"]: row
        for row in period_qs.values("category").annotate(
            total=Sum("amount"), count=Count("id")
        )
    }

    category_breakdown = []
    for code, label in Expense.Category.choices:
        row = raw_cat.get(code, {"total": 0, "count": 0})
        total = row["total"] or 0
        count = row["count"] or 0
        pct = round((total / period_total) * 100, 1) if period_total > 0 else 0.0
        meta = CATEGORY_META[code]
        category_breakdown.append(
            {
                "code": code,
                "label": label,
                "total": total,
                "total_rupiah": format_rupiah(total),
                "count": count,
                "percentage": pct,
                "color": meta["color"],
                "soft": meta["soft"],
                "icon": meta["icon"],
            }
        )

    category_breakdown.sort(key=lambda item: (-item["total"], item["label"]))
    top_category = (
        category_breakdown[0]
        if category_breakdown and category_breakdown[0]["total"] > 0
        else None
    )

    # Data Tren 7 Hari Terakhir (untuk grafik)
    start_7d = today - timedelta(days=6)
    raw_7d = {
        row["date"]: row["total"]
        for row in user_expenses.filter(date__gte=start_7d, date__lte=today)
        .values("date")
        .annotate(total=Sum("amount"))
    }
    trend_7d_labels = []
    trend_7d_values = []
    for offset in range(7):
        day = start_7d + timedelta(days=offset)
        day_label = f"{HARI_SHORT_ID[day.weekday()]}, {day.day} {BULAN_SHORT_ID[day.month]}"
        trend_7d_labels.append(day_label)
        trend_7d_values.append(raw_7d.get(day, 0))

    # Data Tren Periode Terpilih (mingguan, harian bulan terpilih, atau 6 bulan terakhir untuk all-time)
    trend_period_labels = []
    trend_period_values = []
    if is_week_mode:
        raw_week_days = {
            row["date"]: row["total"]
            for row in period_qs.values("date").annotate(total=Sum("amount"))
        }
        for offset in range(7):
            day = week_start + timedelta(days=offset)
            trend_period_labels.append(
                f"{HARI_SHORT_ID[day.weekday()]}, {day.day} {BULAN_SHORT_ID[day.month]}"
            )
            trend_period_values.append(raw_week_days.get(day, 0))
        trend_period_title = f"Harian Minggu ({period_title_primary})"
    elif not is_all_time:
        days_in_month = calendar.monthrange(selected_year, selected_month)[1]
        raw_month_days = {
            row["date"].day: row["total"]
            for row in period_qs.values("date").annotate(total=Sum("amount"))
        }
        for day_num in range(1, days_in_month + 1):
            trend_period_labels.append(f"{day_num} {BULAN_SHORT_ID[selected_month]}")
            trend_period_values.append(raw_month_days.get(day_num, 0))
        trend_period_title = f"Harian {BULAN_ID[selected_month]} {selected_year}"
    else:
        for offset in range(5, -1, -1):
            y, m = _shift_month(today.year, today.month, -offset)
            m_total = (
                user_expenses.filter(date__year=y, date__month=m).aggregate(
                    total=Sum("amount")
                )["total"]
                or 0
            )
            trend_period_labels.append(f"{BULAN_SHORT_ID[m]} {y}")
            trend_period_values.append(m_total)
        trend_period_title = "6 Bulan Terakhir"

    # Peta seluruh tanggal yang memiliki transaksi (untuk titik penanda di kalender interaktif)
    calendar_dates_map = {
        row["date"].strftime("%Y-%m-%d"): {
            "count": row["count"],
            "total": row["total"],
        }
        for row in user_expenses.values("date").annotate(
            count=Count("id"), total=Sum("amount")
        )
    }

    chart_payload = {
        "categories": [
            {
                "code": item["code"],
                "label": item["label"],
                "total": item["total"],
                "color": item["color"],
                "percentage": item["percentage"],
            }
            for item in category_breakdown
        ],
        "trend7d": {
            "labels": trend_7d_labels,
            "values": trend_7d_values,
        },
        "trendPeriod": {
            "title": trend_period_title,
            "labels": trend_period_labels,
            "values": trend_period_values,
        },
        "calendar": {
            "todayIso": today.strftime("%Y-%m-%d"),
            "yesterdayIso": yesterday.strftime("%Y-%m-%d"),
            "selectedDate": selected_date_iso,
            "periodMode": period_mode,
            "periodKey": period_key,
            "periodStart": period_start_iso,
            "periodEnd": period_end_iso,
            "dates": calendar_dates_map,
        },
    }

    # Daftar transaksi dengan metadata visual kategori + nama hari
    expenses = list(period_qs)
    for exp in expenses:
        meta = CATEGORY_META.get(exp.category, CATEGORY_META[Expense.Category.LAINNYA])
        exp.cat_color = meta["color"]
        exp.cat_soft = meta["soft"]
        exp.cat_icon = meta["icon"]
        exp.date_iso = exp.date.strftime("%Y-%m-%d")
        exp.day_name = HARI_SHORT_ID[exp.date.weekday()]
        exp.date_display = f"{exp.day_name}, {exp.date.day} {BULAN_SHORT_ID[exp.date.month]} {exp.date.year}"
        exp.is_today = exp.date == today
        exp.is_yesterday = exp.date == yesterday

    # Data Catatan Hutang & Piutang per user
    active_tab = "hutang" if request.GET.get("tab") == "hutang" else "kas"
    user_debts = Debt.objects.filter(user=user)
    unpaid_debts = user_debts.filter(is_paid=False)

    piutang_agg = unpaid_debts.filter(direction=Debt.Direction.PIUTANG).aggregate(
        total=Sum("amount"), count=Count("id")
    )
    hutang_agg = unpaid_debts.filter(direction=Debt.Direction.HUTANG).aggregate(
        total=Sum("amount"), count=Count("id")
    )
    debt_piutang_total = piutang_agg["total"] or 0
    debt_piutang_count = piutang_agg["count"] or 0
    debt_hutang_total = hutang_agg["total"] or 0
    debt_hutang_count = hutang_agg["count"] or 0
    debt_unpaid_total_count = debt_piutang_count + debt_hutang_count
    debt_net = debt_piutang_total - debt_hutang_total

    debts_list = list(user_debts)
    for d in debts_list:
        d.date_iso = d.date.strftime("%Y-%m-%d")
        d.date_display = f"{HARI_SHORT_ID[d.date.weekday()]}, {d.date.day} {BULAN_SHORT_ID[d.date.month]} {d.date.year}"
        d.due_date_iso = d.due_date.strftime("%Y-%m-%d") if d.due_date else ""
        d.due_date_display = (
            f"{d.due_date.day} {BULAN_SHORT_ID[d.due_date.month]} {d.due_date.year}"
            if d.due_date
            else ""
        )
        d.is_overdue = bool(d.due_date and not d.is_paid and d.due_date < today)
        d.paid_at_display = (
            f"{d.paid_at.day} {BULAN_SHORT_ID[d.paid_at.month]} {d.paid_at.year}"
            if d.paid_at
            else ""
        )

    context = {
        "active_tab": active_tab,
        "debt_piutang_total": debt_piutang_total,
        "debt_piutang_rupiah": format_rupiah(debt_piutang_total),
        "debt_piutang_count": debt_piutang_count,
        "debt_hutang_total": debt_hutang_total,
        "debt_hutang_rupiah": format_rupiah(debt_hutang_total),
        "debt_hutang_count": debt_hutang_count,
        "debt_unpaid_total_count": debt_unpaid_total_count,
        "debt_net": debt_net,
        "debt_net_rupiah": format_rupiah(debt_net),
        "debts": debts_list,
        "has_wallet_entries": has_wallet_entries,
        "current_balance": current_balance,
        "current_balance_rupiah": format_rupiah(current_balance),
        "total_income_all": total_income_all,
        "total_income_all_rupiah": format_rupiah(total_income_all),
        "total_expense_all": total_expense_all,
        "total_expense_all_rupiah": format_rupiah(total_expense_all),
        "balance_remaining_pct": balance_remaining_pct,
        "balance_status": balance_status,
        "balance_status_label": balance_status_label,
        "income_entries": income_entries,
        "income_count": income_count,
        "wallet_history": wallet_history,
        "wallet_history_count": wallet_history_count,
        "today_iso": today.strftime("%Y-%m-%d"),
        "yesterday_iso": yesterday.strftime("%Y-%m-%d"),
        "today_display": f"{HARI_SHORT_ID[today.weekday()]}, {today.day} {BULAN_ID[today.month]} {today.year}",
        "period_mode": period_mode,
        "period_key": period_key,
        "period_label": period_label,
        "period_title_primary": period_title_primary,
        "period_title_secondary": period_title_secondary,
        "period_compare_label": period_compare_label,
        "is_all_time": is_all_time,
        "is_week_mode": is_week_mode,
        "is_current_week": period_key == current_week_key,
        "is_current_month": period_key == current_month_key,
        "current_week_key": current_week_key,
        "current_month_key": current_month_key,
        "prev_period_key": prev_period_key,
        "next_period_key": next_period_key,
        "selected_date_iso": selected_date_iso,
        "today_total": today_total,
        "today_total_rupiah": format_rupiah(today_total),
        "today_count": today_count,
        "period_total": period_total,
        "period_total_rupiah": format_rupiah(period_total),
        "period_count": period_count,
        "prev_month_total_rupiah": (
            format_rupiah(prev_period_total) if prev_period_total is not None else None
        ),
        "month_change_pct": month_change_pct,
        "month_change_abs": abs(month_change_pct) if month_change_pct is not None else None,
        "daily_avg": daily_avg,
        "daily_avg_rupiah": format_rupiah(daily_avg),
        "top_category": top_category,
        "category_breakdown": category_breakdown,
        "category_choices": [
            {
                "code": code,
                "label": label,
                "color": CATEGORY_META[code]["color"],
                "icon": CATEGORY_META[code]["icon"],
            }
            for code, label in Expense.Category.choices
        ],
        "expenses": expenses,
        "form": ExpenseForm(),
        "chart_payload": chart_payload,
    }
    return render(request, "expanses/dashboard.html", context)


@login_required
@require_POST
def expense_create(request):
    period = request.POST.get("period", "")
    form = ExpenseForm(request.POST)
    if form.is_valid():
        expense = form.save(commit=False)
        expense.user = request.user
        expense.save()
        messages.success(
            request,
            f"Pengeluaran '{expense.title}' ({expense.amount_rupiah}) berhasil ditambahkan.",
        )
        if period.startswith("week-"):
            ws, _ = _week_bounds(expense.date)
            period = f"week-{ws.strftime('%Y-%m-%d')}"
        elif period != "all":
            period = expense.date.strftime("%Y-%m")
    else:
        first_err = next(iter(form.errors.values()))[0]
        messages.error(request, f"Gagal menambahkan pengeluaran: {first_err}")
    return _dashboard_redirect(period)


@login_required
@require_POST
def expense_update(request, pk: int):
    period = request.POST.get("period", "")
    expense = get_object_or_404(Expense, pk=pk, user=request.user)
    form = ExpenseForm(request.POST, instance=expense)
    if form.is_valid():
        updated = form.save()
        messages.success(
            request,
            f"Pengeluaran '{updated.title}' ({updated.amount_rupiah}) berhasil diperbarui.",
        )
    else:
        first_err = next(iter(form.errors.values()))[0]
        messages.error(request, f"Gagal memperbarui pengeluaran: {first_err}")
    return _dashboard_redirect(period)


@login_required
@require_POST
def expense_delete(request, pk: int):
    period = request.POST.get("period", "")
    expense = get_object_or_404(Expense, pk=pk, user=request.user)
    title = expense.title
    nominal = expense.amount_rupiah
    expense.delete()
    messages.info(request, f"Pengeluaran '{title}' ({nominal}) telah dihapus.")
    return _dashboard_redirect(period)


@login_required
@require_POST
def income_create(request):
    period = request.POST.get("period", "")
    form = IncomeForm(request.POST)
    if form.is_valid():
        income = form.save(commit=False)
        income.user = request.user
        income.kind = Income.Kind.UANG_MASUK
        income.save()
        messages.success(
            request,
            f"Saldo bertambah {income.amount_rupiah} ({income.title}).",
        )
    else:
        first_err = next(iter(form.errors.values()))[0]
        messages.error(request, f"Gagal menambah uang masuk: {first_err}")
    return _dashboard_redirect(period)


@login_required
@require_POST
def balance_adjust(request):
    period = request.POST.get("period", "")
    form = BalanceAdjustForm(request.POST)
    if form.is_valid():
        target = form.cleaned_data["target_balance"]
        note = form.cleaned_data.get("note", "").strip()
        user_incomes = Income.objects.filter(user=request.user)
        user_expenses = Expense.objects.filter(user=request.user)
        total_income_all = user_incomes.aggregate(total=Sum("amount"))["total"] or 0
        total_expense_all = user_expenses.aggregate(total=Sum("amount"))["total"] or 0
        current_balance = total_income_all - total_expense_all
        diff = target - current_balance

        if diff == 0 and user_incomes.exists():
            messages.info(request, f"Saldo kamu sudah berada di {format_rupiah(target)}.")
        else:
            is_first = not user_incomes.exists()
            Income.objects.create(
                user=request.user,
                title="Saldo Awal" if is_first else "Penyesuaian Saldo",
                amount=diff,
                kind=(
                    Income.Kind.UANG_MASUK
                    if is_first
                    else Income.Kind.PENYESUAIAN
                ),
                date=timezone.localdate(),
                note=note or f"Saldo diatur ke {format_rupiah(target)}",
            )
            messages.success(
                request,
                f"Uang kamu sekarang berhasil diatur menjadi {format_rupiah(target)}.",
            )
    else:
        first_err = next(iter(form.errors.values()))[0]
        messages.error(request, f"Gagal mengatur saldo: {first_err}")
    return _dashboard_redirect(period)


@login_required
@require_POST
def income_delete(request, pk: int):
    period = request.POST.get("period", "")
    income = get_object_or_404(Income, pk=pk, user=request.user)
    title = income.title
    nominal = income.amount_rupiah
    income.delete()
    messages.info(request, f"Catatan '{title}' ({nominal}) telah dihapus dari riwayat saldo.")
    return _dashboard_redirect(period)


@login_required
@require_POST
def debt_create(request):
    period = request.POST.get("period", "")
    sync_wallet = request.POST.get("sync_wallet") == "1"
    form = DebtForm(request.POST)
    if form.is_valid():
        debt = form.save(commit=False)
        debt.user = request.user
        debt.save()
        extra_msg = ""
        if sync_wallet:
            if debt.direction == Debt.Direction.PIUTANG:
                Expense.objects.create(
                    user=request.user,
                    title=f"Pinjamkan ke {debt.person_name}",
                    amount=debt.amount,
                    category=Expense.Category.LAINNYA,
                    date=debt.date,
                    note=debt.note or "Dicatat dari fitur Hutang",
                )
                extra_msg = " Saldo otomatis dikurangi."
            else:
                Income.objects.create(
                    user=request.user,
                    title=f"Pinjaman dari {debt.person_name}",
                    amount=debt.amount,
                    kind=Income.Kind.UANG_MASUK,
                    date=debt.date,
                    note=debt.note or "Dicatat dari fitur Hutang",
                )
                extra_msg = " Saldo otomatis ditambah."
        messages.success(
            request,
            f"Catatan {debt.get_direction_display().lower()} ({debt.person_name} · {debt.amount_rupiah}) disimpan.{extra_msg}",
        )
    else:
        first_err = next(iter(form.errors.values()))[0]
        messages.error(request, f"Gagal menyimpan catatan hutang: {first_err}")
    return _dashboard_redirect(period, tab="hutang")


@login_required
@require_POST
def debt_update(request, pk: int):
    period = request.POST.get("period", "")
    debt = get_object_or_404(Debt, pk=pk, user=request.user)
    form = DebtForm(request.POST, instance=debt)
    if form.is_valid():
        updated = form.save()
        messages.success(
            request,
            f"Catatan hutang '{updated.person_name}' ({updated.amount_rupiah}) berhasil diperbarui.",
        )
    else:
        first_err = next(iter(form.errors.values()))[0]
        messages.error(request, f"Gagal memperbarui catatan hutang: {first_err}")
    return _dashboard_redirect(period, tab="hutang")


@login_required
@require_POST
def debt_toggle_paid(request, pk: int):
    period = request.POST.get("period", "")
    sync_wallet = request.POST.get("sync_wallet") == "1"
    debt = get_object_or_404(Debt, pk=pk, user=request.user)

    if not debt.is_paid:
        debt.is_paid = True
        debt.paid_at = timezone.localdate()
        debt.save(update_fields=["is_paid", "paid_at"])
        extra_msg = ""
        if sync_wallet:
            if debt.direction == Debt.Direction.PIUTANG:
                Income.objects.create(
                    user=request.user,
                    title=f"Pelunasan dari {debt.person_name}",
                    amount=debt.amount,
                    kind=Income.Kind.UANG_MASUK,
                    date=debt.paid_at,
                    note=debt.note or "Pelunasan hutang ke saya",
                )
                extra_msg = " Saldo otomatis bertambah."
            else:
                Expense.objects.create(
                    user=request.user,
                    title=f"Bayar hutang ke {debt.person_name}",
                    amount=debt.amount,
                    category=Expense.Category.LAINNYA,
                    date=debt.paid_at,
                    note=debt.note or "Pelunasan hutang saya",
                )
                extra_msg = " Saldo otomatis berkurang."
        messages.success(
            request,
            f"Catatan {debt.person_name} ({debt.amount_rupiah}) ditandai lunas.{extra_msg}",
        )
    else:
        debt.is_paid = False
        debt.paid_at = None
        debt.save(update_fields=["is_paid", "paid_at"])
        messages.info(
            request,
            f"Status lunas '{debt.person_name}' dibatalkan (kembali belum lunas).",
        )
    return _dashboard_redirect(period, tab="hutang")


@login_required
@require_POST
def debt_delete(request, pk: int):
    period = request.POST.get("period", "")
    debt = get_object_or_404(Debt, pk=pk, user=request.user)
    person = debt.person_name
    nominal = debt.amount_rupiah
    debt.delete()
    messages.info(request, f"Catatan hutang '{person}' ({nominal}) telah dihapus.")
    return _dashboard_redirect(period, tab="hutang")


@require_GET
def pwa_manifest(request):
    manifest = {
        "id": "/",
        "name": "DompetKu — Buku Kas Harian",
        "short_name": "DompetKu",
        "description": "Pencatat uang saku dan pengeluaran harian pribadi",
        "lang": "id",
        "start_url": "/",
        "scope": "/",
        "display": "standalone",
        "orientation": "portrait-primary",
        "background_color": "#071124",
        "theme_color": "#071124",
        "icons": [
            {
                "src": static("expanses/icons/icon-192.png"),
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "any maskable",
            },
            {
                "src": static("expanses/icons/icon-512.png"),
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "any maskable",
            },
            {
                "src": static("expanses/icons/icon.svg"),
                "sizes": "any",
                "type": "image/svg+xml",
            },
        ],
        "shortcuts": [
            {
                "name": "Catat pengeluaran",
                "short_name": "Pengeluaran",
                "description": "Langsung catat pengeluaran baru",
                "url": "/?action=add",
                "icons": [
                    {
                        "src": static("expanses/icons/icon-192.png"),
                        "sizes": "192x192",
                        "type": "image/png",
                    }
                ],
            },
            {
                "name": "Tambah uang masuk",
                "short_name": "Tambah uang",
                "description": "Tambah uang saku atau atur saldo",
                "url": "/?action=wallet",
                "icons": [
                    {
                        "src": static("expanses/icons/icon-192.png"),
                        "sizes": "192x192",
                        "type": "image/png",
                    }
                ],
            },
        ],
    }
    return JsonResponse(manifest, content_type="application/manifest+json")


@require_GET
def pwa_service_worker(request):
    response = render(
        request,
        "expanses/sw.js",
        {
            "static_css": static("expanses/css/style.css"),
            "static_js": static("expanses/js/dashboard.js"),
            "icon_192": static("expanses/icons/icon-192.png"),
            "icon_512": static("expanses/icons/icon-512.png"),
            "offline_url": reverse("expanses:pwa_offline"),
        },
        content_type="application/javascript",
    )
    response["Service-Worker-Allowed"] = "/"
    response["Cache-Control"] = "no-cache"
    return response


@require_GET
def pwa_offline(request):
    return render(request, "expanses/offline.html")


@login_required
@user_passes_test(lambda u: u.is_staff, login_url="expanses:dashboard")
def admin_panel(request):
    User = get_user_model()
    users_qs = User.objects.order_by("-date_joined")

    total_users = users_qs.count()
    total_income_all = Income.objects.aggregate(total=Sum("amount"))["total"] or 0
    total_expense_all = Expense.objects.aggregate(total=Sum("amount"))["total"] or 0
    total_tx_count = Expense.objects.count() + Income.objects.count()

    user_rows = []
    for u in users_qs:
        u_inc = Income.objects.filter(user=u).aggregate(total=Sum("amount"))["total"] or 0
        u_exp = Expense.objects.filter(user=u).aggregate(total=Sum("amount"))["total"] or 0
        u_tx = Expense.objects.filter(user=u).count() + Income.objects.filter(user=u).count()
        user_rows.append(
            {
                "id": u.id,
                "username": u.username,
                "full_name": u.first_name or "-",
                "email": u.email or "-",
                "is_superuser": u.is_superuser,
                "is_staff": u.is_staff,
                "balance_rupiah": format_rupiah(u_inc - u_exp),
                "tx_count": u_tx,
                "date_joined": u.date_joined,
                "last_login": u.last_login,
            }
        )

    recent_expenses = Expense.objects.select_related("user").order_by("-date", "-id")[:15]

    context = {
        "total_users": total_users,
        "total_income_rupiah": format_rupiah(total_income_all),
        "total_expense_rupiah": format_rupiah(total_expense_all),
        "total_tx_count": total_tx_count,
        "user_rows": user_rows,
        "recent_expenses": recent_expenses,
    }
    return render(request, "expanses/admin_panel.html", context)


@login_required
@user_passes_test(lambda u: u.is_staff, login_url="expanses:dashboard")
@require_POST
def admin_toggle_staff(request, user_id: int):
    User = get_user_model()
    target = get_object_or_404(User, pk=user_id)
    if target == request.user:
        messages.error(request, "Kamu tidak bisa mengubah status admin akunmu sendiri.")
        return redirect("expanses:admin_panel")
    target.is_staff = not target.is_staff
    target.save(update_fields=["is_staff"])
    status_txt = "Admin" if target.is_staff else "Pengguna biasa"
    messages.success(request, f"Peran '{target.username}' diubah menjadi {status_txt}.")
    return redirect("expanses:admin_panel")


@login_required
@user_passes_test(lambda u: u.is_staff, login_url="expanses:dashboard")
@require_POST
def admin_reset_password(request, user_id: int):
    User = get_user_model()
    target = get_object_or_404(User, pk=user_id)
    new_pw = (request.POST.get("new_password") or "").strip()
    if len(new_pw) < 8:
        messages.error(request, "Password baru minimal 8 karakter.")
        return redirect("expanses:admin_panel")
    target.set_password(new_pw)
    target.save(update_fields=["password"])
    messages.success(request, f"Password untuk '{target.username}' berhasil diperbarui.")
    return redirect("expanses:admin_panel")


@login_required
@user_passes_test(lambda u: u.is_staff, login_url="expanses:dashboard")
@require_POST
def admin_delete_user(request, user_id: int):
    User = get_user_model()
    target = get_object_or_404(User, pk=user_id)
    if target == request.user:
        messages.error(request, "Kamu tidak bisa menghapus akun yang sedang dipakai.")
        return redirect("expanses:admin_panel")
    username = target.username
    target.delete()
    messages.info(request, f"Akun '{username}' beserta datanya telah dihapus.")
    return redirect("expanses:admin_panel")


@login_required
@user_passes_test(lambda u: u.is_staff, login_url="expanses:dashboard")
@require_POST
def admin_delete_expense(request, pk: int):
    exp = get_object_or_404(Expense, pk=pk)
    title = exp.title
    exp.delete()
    messages.info(request, f"Pengeluaran '{title}' telah dihapus.")
    return redirect("expanses:admin_panel")


