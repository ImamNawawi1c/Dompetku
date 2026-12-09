from django.contrib import admin

from .models import Debt, Expense, Income

admin.site.site_header = "DompetKu Admin"
admin.site.site_title = "DompetKu Admin"
admin.site.index_title = "Kelola Pengeluaran Harian"


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ("title", "amount_rupiah", "category", "date", "user")
    list_filter = ("user", "category", "date")
    search_fields = ("title", "note", "user__username")
    date_hierarchy = "date"
    ordering = ("-date", "-id")
    list_per_page = 25

    @admin.display(description="Nominal", ordering="amount")
    def amount_rupiah(self, obj):
        return obj.amount_rupiah


@admin.register(Income)
class IncomeAdmin(admin.ModelAdmin):
    list_display = ("title", "amount_rupiah", "kind", "date", "user")
    list_filter = ("user", "kind", "date")
    search_fields = ("title", "note", "user__username")
    date_hierarchy = "date"
    ordering = ("-date", "-id")
    list_per_page = 25

    @admin.display(description="Nominal", ordering="amount")
    def amount_rupiah(self, obj):
        return obj.amount_rupiah


@admin.register(Debt)
class DebtAdmin(admin.ModelAdmin):
    list_display = ("person_name", "direction", "amount_rupiah", "date", "is_paid", "user")
    list_filter = ("user", "direction", "is_paid", "date")
    search_fields = ("person_name", "note", "user__username")
    date_hierarchy = "date"
    ordering = ("is_paid", "-date", "-id")
    list_per_page = 25

    @admin.display(description="Nominal", ordering="amount")
    def amount_rupiah(self, obj):
        return obj.amount_rupiah

