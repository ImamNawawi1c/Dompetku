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
