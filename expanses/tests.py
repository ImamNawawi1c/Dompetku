from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from .models import Debt, Expense, Income

User = get_user_model()


class AuthAndDashboardTests(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        self.url = reverse("expanses:dashboard")
        self.user = User.objects.create_user(
            username="imam_test",
            password="PasswordKuat123!",
            first_name="Imam",
        )
        self.client.force_login(self.user)

    def test_anonymous_redirected_to_login(self):
        self.client.logout()
        resp = self.client.get(self.url)
        self.assertRedirects(resp, f"{reverse('expanses:login')}?next={self.url}")

    def test_register_login_and_logout_flow(self):
        self.client.logout()

        reg_resp = self.client.post(
            reverse("expanses:register"),
            {
                "username": "budi_baru",
                "first_name": "Budi",
                "email": "budi@example.com",
                "password1": "RahasiaAman99!",
                "password2": "RahasiaAman99!",
            },
            follow=True,
        )
        self.assertEqual(reg_resp.status_code, 200)
        self.assertTrue(User.objects.filter(username="budi_baru").exists())
        self.assertEqual(reg_resp.context["current_balance"], 0)

        out_resp = self.client.post(reverse("expanses:logout"), follow=True)
        self.assertRedirects(out_resp, reverse("expanses:login"))

        in_resp = self.client.post(
            reverse("expanses:login"),
            {"username": "budi_baru", "password": "RahasiaAman99!"},
            follow=True,
        )
        self.assertEqual(in_resp.status_code, 200)
        self.assertContains(in_resp, "Budi")

    def test_user_data_is_isolated(self):
        exp_a = Expense.objects.create(
            user=self.user,
            title="Makan Siang Imam",
            amount=25000,
            category=Expense.Category.MAKANAN,
            date=self.today,
        )
        inc_a = Income.objects.create(
            user=self.user,
            title="Uang Saku Imam",
            amount=250000,
            date=self.today,
        )

        other = User.objects.create_user(
            username="user_lain",
            password="PasswordKuat123!",
        )
        self.client.force_login(other)

        resp = self.client.get(self.url)
        self.assertEqual(resp.context["current_balance"], 0)
        self.assertEqual(resp.context["period_count"], 0)
        self.assertNotContains(resp, "Makan Siang Imam")

        # User lain tidak boleh edit/hapus data milik user A
        del_exp = self.client.post(reverse("expanses:expense_delete", args=[exp_a.pk]))
        self.assertEqual(del_exp.status_code, 404)
        del_inc = self.client.post(reverse("expanses:income_delete", args=[inc_a.pk]))
        self.assertEqual(del_inc.status_code, 404)
        self.assertEqual(Expense.objects.count(), 1)
        self.assertEqual(Income.objects.count(), 1)

    def test_dashboard_loads_empty(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "DompetKu")
        self.assertEqual(response.context["today_total"], 0)
        self.assertEqual(response.context["period_total"], 0)

    def test_dashboard_summary_and_category_breakdown(self):
        Expense.objects.create(
            user=self.user,
            title="Makan Siang",
            amount=25000,
            category=Expense.Category.MAKANAN,
            date=self.today,
        )
        Expense.objects.create(
            user=self.user,
            title="Print Tugas",
            amount=15000,
            category=Expense.Category.KULIAH,
            date=self.today,
        )

        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["today_total"], 40000)
        self.assertEqual(response.context["today_count"], 2)
        self.assertEqual(response.context["period_total"], 40000)
        self.assertEqual(response.context["top_category"]["code"], Expense.Category.MAKANAN)
        self.assertEqual(response.context["top_category"]["percentage"], 62.5)

    def test_create_expense_with_formatted_rupiah(self):
        response = self.client.post(
            reverse("expanses:expense_create"),
            {
                "title": "Bensin Motor",
                "amount": "35.000",
                "category": Expense.Category.TRANSPORTASI,
                "date": self.today.strftime("%Y-%m-%d"),
                "note": "Pertalite full tank",
                "period": self.today.strftime("%Y-%m"),
            },
            follow=True,
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Expense.objects.count(), 1)
        exp = Expense.objects.first()
        self.assertEqual(exp.amount, 35000)
        self.assertEqual(exp.user, self.user)

    def test_update_and_delete_expense(self):
        exp = Expense.objects.create(
            user=self.user,
            title="Kopi",
            amount=18000,
            category=Expense.Category.MAKANAN,
            date=self.today,
        )

        update_resp = self.client.post(
            reverse("expanses:expense_update", args=[exp.pk]),
            {
                "title": "Kopi Susu",
                "amount": "22.000",
                "category": Expense.Category.HIBURAN,
                "date": self.today.strftime("%Y-%m-%d"),
                "note": "Bareng teman",
                "period": self.today.strftime("%Y-%m"),
            },
            follow=True,
        )
        self.assertEqual(update_resp.status_code, 200)
        exp.refresh_from_db()
        self.assertEqual(exp.title, "Kopi Susu")
        self.assertEqual(exp.amount, 22000)
        self.assertEqual(exp.category, Expense.Category.HIBURAN)

        delete_resp = self.client.post(
            reverse("expanses:expense_delete", args=[exp.pk]),
            {"period": self.today.strftime("%Y-%m")},
            follow=True,
        )
        self.assertEqual(delete_resp.status_code, 200)
        self.assertEqual(Expense.objects.count(), 0)

    def test_period_all_time_filter(self):
        old_date = date(2025, 1, 15)
        Expense.objects.create(
            user=self.user,
            title="Buku Lama",
            amount=50000,
            category=Expense.Category.KULIAH,
            date=old_date,
        )
        Expense.objects.create(
            user=self.user,
            title="Sarapan",
            amount=12000,
            category=Expense.Category.MAKANAN,
            date=self.today - timedelta(days=1) if self.today.day > 1 else self.today,
        )

        all_resp = self.client.get(f"{self.url}?period=all")
        self.assertEqual(all_resp.status_code, 200)
        self.assertEqual(all_resp.context["period_total"], 62000)
        self.assertEqual(all_resp.context["period_count"], 2)

    def test_wallet_balance_decreases_automatically_on_expense(self):
        resp_in = self.client.post(
            reverse("expanses:income_create"),
            {
                "title": "Uang Saku Mingguan",
                "amount": "250.000",
                "date": self.today.strftime("%Y-%m-%d"),
                "note": "Minggu pertama",
                "period": self.today.strftime("%Y-%m"),
            },
            follow=True,
        )
        self.assertEqual(resp_in.status_code, 200)
        self.assertEqual(resp_in.context["current_balance"], 250000)
        self.assertEqual(resp_in.context["balance_remaining_pct"], 100.0)

        resp_exp = self.client.post(
            reverse("expanses:expense_create"),
            {
                "title": "Makan + Es Teh",
                "amount": "35.000",
                "category": Expense.Category.MAKANAN,
                "date": self.today.strftime("%Y-%m-%d"),
                "period": self.today.strftime("%Y-%m"),
            },
            follow=True,
        )
        self.assertEqual(resp_exp.status_code, 200)
        self.assertEqual(resp_exp.context["current_balance"], 215000)
        self.assertEqual(resp_exp.context["balance_remaining_pct"], 86.0)
        self.assertContains(resp_exp, "Rp 215.000")

        resp_adj = self.client.post(
            reverse("expanses:balance_adjust"),
            {
                "target_balance": "180.000",
                "note": "Cek dompet fisik",
                "period": self.today.strftime("%Y-%m"),
            },
            follow=True,
        )
        self.assertEqual(resp_adj.status_code, 200)
        self.assertEqual(resp_adj.context["current_balance"], 180000)

        Expense.objects.create(
            user=self.user,
            title="Parkir & Jajan",
            amount=20000,
            category=Expense.Category.TRANSPORTASI,
            date=self.today,
        )
        resp_after = self.client.get(self.url)
        self.assertEqual(resp_after.context["current_balance"], 160000)
        history_types = {item["entry_type"] for item in resp_after.context["wallet_history"]}
        self.assertEqual(history_types, {"income", "expense"})
        self.assertEqual(resp_after.context["wallet_history_count"], 4)

    def test_income_delete_updates_balance(self):
        inc = Income.objects.create(
            user=self.user,
            title="Tambahan",
            amount=100000,
            date=self.today,
        )
        resp = self.client.post(
            reverse("expanses:income_delete", args=[inc.pk]),
            {"period": self.today.strftime("%Y-%m")},
            follow=True,
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(Income.objects.count(), 0)
        self.assertEqual(resp.context["current_balance"], 0)

    def test_pwa_endpoints_accessible_without_login(self):
        self.client.logout()

        manifest_resp = self.client.get(reverse("expanses:pwa_manifest"))
        self.assertEqual(manifest_resp.status_code, 200)
        self.assertIn("application/manifest+json", manifest_resp["Content-Type"])
        data = manifest_resp.json()
        self.assertEqual(data["short_name"], "DompetKu")
        self.assertEqual(data["display"], "standalone")
        self.assertEqual(data["background_color"], "#071124")
        self.assertTrue(len(data["icons"]) >= 2)

        login_resp = self.client.get(reverse("expanses:login"))
        self.assertEqual(login_resp.status_code, 200)
        self.assertContains(login_resp, 'id="appSplash"')

        sw_resp = self.client.get(reverse("expanses:pwa_sw"))
        self.assertEqual(sw_resp.status_code, 200)
        self.assertIn("javascript", sw_resp["Content-Type"])
        self.assertEqual(sw_resp["Service-Worker-Allowed"], "/")

        offline_resp = self.client.get(reverse("expanses:pwa_offline"))
        self.assertEqual(offline_resp.status_code, 200)
        self.assertContains(offline_resp, "Tidak terhubung ke server")

    def test_admin_panel_access_control(self):
        admin_url = reverse("expanses:admin_panel")

        # User biasa diarahkan kembali ke dashboard dan tidak melihat tombol Admin DompetKu
        dash_resp = self.client.get(self.url)
        self.assertNotContains(dash_resp, "Admin DompetKu")
        denied_resp = self.client.get(admin_url)
        self.assertEqual(denied_resp.status_code, 302)

        # Superuser dapat mengakses Admin DompetKu
        admin_user = User.objects.create_superuser(
            username="founder_imam",
            email="imam@example.com",
            password="PasswordKuat123!",
        )
        self.client.force_login(admin_user)
        dash_admin = self.client.get(self.url)
        self.assertContains(dash_admin, "Admin DompetKu")

        panel_resp = self.client.get(admin_url)
        self.assertEqual(panel_resp.status_code, 200)
        self.assertContains(panel_resp, "Admin DompetKu")
        self.assertContains(panel_resp, "founder_imam")

    def test_weekly_period_and_calendar_date_payload(self):
        monday = self.today - timedelta(days=self.today.weekday())
        last_week_day = monday - timedelta(days=2)

        Expense.objects.create(
            user=self.user,
            title="Makan Minggu Ini",
            amount=30000,
            category=Expense.Category.MAKANAN,
            date=self.today,
        )
        Expense.objects.create(
            user=self.user,
            title="Makan Minggu Lalu",
            amount=20000,
            category=Expense.Category.MAKANAN,
            date=last_week_day,
        )

        resp = self.client.get(f"{self.url}?period=week&date={self.today.strftime('%Y-%m-%d')}")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.context["is_week_mode"])
        self.assertTrue(resp.context["is_current_week"])
        self.assertEqual(resp.context["period_total"], 30000)
        self.assertEqual(resp.context["period_count"], 1)
        self.assertEqual(resp.context["period_compare_label"], "vs minggu lalu")
        self.assertEqual(resp.context["month_change_pct"], 50.0)
        self.assertEqual(resp.context["selected_date_iso"], self.today.strftime("%Y-%m-%d"))

        cal_dates = resp.context["chart_payload"]["calendar"]["dates"]
        self.assertIn(self.today.strftime("%Y-%m-%d"), cal_dates)
        self.assertIn(last_week_day.strftime("%Y-%m-%d"), cal_dates)
        self.assertEqual(cal_dates[self.today.strftime("%Y-%m-%d")]["total"], 30000)

    def test_debt_crud_and_flexible_wallet_sync(self):
        # Modal awal Rp 200.000
        Income.objects.create(user=self.user, title="Uang Saku", amount=200000, date=self.today)

        # 1. Catat piutang (Hutang ke saya) Rp 50.000 DENGAN sync_wallet=1 -> saldo berkurang jadi 150.000
        resp1 = self.client.post(
            reverse("expanses:debt_create"),
            {
                "direction": Debt.Direction.PIUTANG,
                "person_name": "Dimas",
                "amount": "50.000",
                "date": self.today.strftime("%Y-%m-%d"),
                "note": "Talangin makan",
                "sync_wallet": "1",
            },
            follow=True,
        )
        self.assertEqual(resp1.status_code, 200)
        self.assertEqual(resp1.context["active_tab"], "hutang")
        self.assertEqual(resp1.context["debt_piutang_total"], 50000)
        self.assertEqual(resp1.context["current_balance"], 150000)

        # 2. Catat hutang saya Rp 30.000 TANPA sync_wallet -> saldo tetap 150.000
        resp2 = self.client.post(
            reverse("expanses:debt_create"),
            {
                "direction": Debt.Direction.HUTANG,
                "person_name": "Budi",
                "amount": "30.000",
                "date": self.today.strftime("%Y-%m-%d"),
                "note": "Pinjam parkir",
            },
            follow=True,
        )
        self.assertEqual(resp2.context["debt_hutang_total"], 30000)
        self.assertEqual(resp2.context["debt_net"], 20000)
        self.assertEqual(resp2.context["current_balance"], 150000)

        piutang_obj = Debt.objects.get(person_name="Dimas")
        hutang_obj = Debt.objects.get(person_name="Budi")

        # 3. Tandai lunas piutang Dimas DENGAN sync_wallet=1 -> saldo balik ke 200.000
        resp3 = self.client.post(
            reverse("expanses:debt_toggle_paid", args=[piutang_obj.pk]),
            {"sync_wallet": "1"},
            follow=True,
        )
        self.assertEqual(resp3.context["debt_piutang_total"], 0)
        self.assertEqual(resp3.context["current_balance"], 200000)

        # 4. Tandai lunas hutang saya ke Budi DENGAN sync_wallet=1 -> saldo berkurang ke 170.000
        resp4 = self.client.post(
            reverse("expanses:debt_toggle_paid", args=[hutang_obj.pk]),
            {"sync_wallet": "1"},
            follow=True,
        )
        self.assertEqual(resp4.context["debt_hutang_total"], 0)
        self.assertEqual(resp4.context["current_balance"], 170000)

        # 5. Isolasi antar user: user lain tidak bisa hapus hutang milik self.user
        other = User.objects.create_user(username="orang_lain", password="PasswordKuat123!")
        self.client.force_login(other)
        del_denied = self.client.post(reverse("expanses:debt_delete", args=[piutang_obj.pk]))
        self.assertEqual(del_denied.status_code, 404)
        self.assertEqual(Debt.objects.count(), 2)
