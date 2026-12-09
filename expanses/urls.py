from django.urls import path

from . import views

app_name = "expanses"

urlpatterns = [
    path("", views.dashboard, name="dashboard"),
    path("masuk/", views.login_view, name="login"),
    path("daftar/", views.register_view, name="register"),
    path("keluar/", views.logout_view, name="logout"),
    path("panel-admin/", views.admin_panel, name="admin_panel"),
    path("panel-admin/user/<int:user_id>/peran/", views.admin_toggle_staff, name="admin_toggle_staff"),
    path("panel-admin/user/<int:user_id>/password/", views.admin_reset_password, name="admin_reset_password"),
    path("panel-admin/user/<int:user_id>/hapus/", views.admin_delete_user, name="admin_delete_user"),
    path("panel-admin/pengeluaran/<int:pk>/hapus/", views.admin_delete_expense, name="admin_delete_expense"),
    path("tambah/", views.expense_create, name="expense_create"),
    path("ubah/<int:pk>/", views.expense_update, name="expense_update"),
    path("hapus/<int:pk>/", views.expense_delete, name="expense_delete"),
    path("saldo/tambah/", views.income_create, name="income_create"),
    path("saldo/atur/", views.balance_adjust, name="balance_adjust"),
    path("saldo/hapus/<int:pk>/", views.income_delete, name="income_delete"),
    path("hutang/tambah/", views.debt_create, name="debt_create"),
    path("hutang/ubah/<int:pk>/", views.debt_update, name="debt_update"),
    path("hutang/lunas/<int:pk>/", views.debt_toggle_paid, name="debt_toggle_paid"),
    path("hutang/hapus/<int:pk>/", views.debt_delete, name="debt_delete"),
    path("manifest.webmanifest", views.pwa_manifest, name="pwa_manifest"),
    path("sw.js", views.pwa_service_worker, name="pwa_sw"),
    path("offline/", views.pwa_offline, name="pwa_offline"),
]
