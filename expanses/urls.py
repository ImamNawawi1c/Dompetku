from django.urls import path

from . import views

app_name = "expanses"

urlpatterns = [
    path("", views.dashboard, name="dashboard"),
    path("masuk/", views.login_view, name="login"),
    path("daftar/", views.register_view, name="register"),
    path("keluar/", views.logout_view, name="logout"),
    path("panel-admin/", views.admin_panel, name="admin_panel"),
    path("tambah/", views.expense_create, name="expense_create"),
    path("ubah/<int:pk>/", views.expense_update, name="expense_update"),
    path("hapus/<int:pk>/", views.expense_delete, name="expense_delete"),
    path("saldo/tambah/", views.income_create, name="income_create"),
    path("saldo/atur/", views.balance_adjust, name="balance_adjust"),
    path("saldo/hapus/<int:pk>/", views.income_delete, name="income_delete"),
    path("manifest.webmanifest", views.pwa_manifest, name="pwa_manifest"),
    path("sw.js", views.pwa_service_worker, name="pwa_sw"),
    path("offline/", views.pwa_offline, name="pwa_offline"),
]
