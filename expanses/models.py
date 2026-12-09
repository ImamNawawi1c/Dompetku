from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from .utils import format_rupiah


class Expense(models.Model):
    """Satu catatan pengeluaran harian."""

    class Category(models.TextChoices):
        MAKANAN = "makanan", "Makanan"
        TRANSPORTASI = "transportasi", "Transportasi"
        KULIAH = "kuliah", "Kuliah"
        HIBURAN = "hiburan", "Hiburan"
        LAINNYA = "lainnya", "Lainnya"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="expenses",
        verbose_name="Pengguna",
        null=True,
        blank=True,
    )

    title = models.CharField(
        "Nama pengeluaran",
        max_length=150,
        help_text="Contoh: Makan Siang, Bensin",
    )
    amount = models.BigIntegerField(
        "Nominal (Rp)",
        validators=[MinValueValidator(1, message="Nominal harus lebih dari 0.")],
    )
    category = models.CharField(
        "Kategori",
        max_length=20,
        choices=Category.choices,
        default=Category.LAINNYA,
    )
    date = models.DateField("Tanggal transaksi")
    note = models.TextField("Catatan", blank=True, null=True)

    class Meta:
        verbose_name = "Pengeluaran"
        verbose_name_plural = "Pengeluaran"
        ordering = ["-date", "-id"]
        indexes = [
            models.Index(fields=["date"]),
            models.Index(fields=["category"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} - {self.amount_rupiah}"

    @property
    def amount_rupiah(self) -> str:
        return format_rupiah(self.amount)


class Income(models.Model):
    """Catatan uang masuk / uang saku atau penyesuaian saldo."""

    class Kind(models.TextChoices):
        UANG_MASUK = "uang_masuk", "Uang Masuk"
        PENYESUAIAN = "penyesuaian", "Penyesuaian Saldo"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="incomes",
        verbose_name="Pengguna",
        null=True,
        blank=True,
    )

    title = models.CharField(
        "Sumber / Keterangan",
        max_length=150,
        default="Uang Saku Mingguan",
        help_text="Contoh: Uang Saku Mingguan, Transfer Orang Tua, Saldo Awal",
    )
    amount = models.BigIntegerField("Nominal (Rp)")
    kind = models.CharField(
        "Jenis",
        max_length=20,
        choices=Kind.choices,
        default=Kind.UANG_MASUK,
    )
    date = models.DateField("Tanggal")
    note = models.TextField("Catatan", blank=True, null=True)

    class Meta:
        verbose_name = "Uang Masuk / Saldo"
        verbose_name_plural = "Uang Masuk / Saldo"
        ordering = ["-date", "-id"]
        indexes = [
            models.Index(fields=["date"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.amount_rupiah})"

    @property
    def amount_rupiah(self) -> str:
        return format_rupiah(self.amount)


class Debt(models.Model):
    """Catatan hutang-piutang pribadi (hutang ke saya vs hutang saya)."""

    class Direction(models.TextChoices):
        PIUTANG = "piutang", "Hutang ke saya"
        HUTANG = "hutang", "Hutang saya"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="debts",
        verbose_name="Pengguna",
        null=True,
        blank=True,
    )
    direction = models.CharField(
        "Jenis",
        max_length=16,
        choices=Direction.choices,
        default=Direction.PIUTANG,
    )
    person_name = models.CharField(
        "Nama orang",
        max_length=120,
        help_text="Contoh: Budi, Dimas",
    )
    amount = models.BigIntegerField(
        "Nominal (Rp)",
        validators=[MinValueValidator(1, message="Nominal harus lebih dari 0.")],
    )
    date = models.DateField("Tanggal")
    due_date = models.DateField("Jatuh tempo", blank=True, null=True)
    note = models.TextField("Keterangan", blank=True, null=True)
    is_paid = models.BooleanField("Sudah lunas", default=False)
    paid_at = models.DateField("Tanggal lunas", blank=True, null=True)

    class Meta:
        verbose_name = "Catatan Hutang"
        verbose_name_plural = "Catatan Hutang"
        ordering = ["is_paid", "-date", "-id"]
        indexes = [
            models.Index(fields=["direction", "is_paid"]),
            models.Index(fields=["date"]),
        ]

    def __str__(self) -> str:
        status = "Lunas" if self.is_paid else "Belum lunas"
        return f"{self.get_direction_display()} - {self.person_name} ({self.amount_rupiah}) [{status}]"

    @property
    def amount_rupiah(self) -> str:
        return format_rupiah(self.amount)

