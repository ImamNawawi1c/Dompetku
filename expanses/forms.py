import re
from django import forms
from django.contrib.auth import get_user_model
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.utils import timezone

from .models import Debt, Expense, Income

User = get_user_model()


class RupiahIntegerField(forms.IntegerField):
    """IntegerField yang menerima input berformat Rupiah seperti '15.000' atau 'Rp 15.000'."""

    def to_python(self, value):
        if isinstance(value, str):
            cleaned = re.sub(r"[Rr][Pp]\.?|\s|\.|,", "", value.strip())
            value = cleaned
        return super().to_python(value)


class ExpenseForm(forms.ModelForm):
    amount = RupiahIntegerField(
        label="Nominal (Rp)",
        min_value=1,
        error_messages={
            "required": "Nominal wajib diisi.",
            "invalid": "Masukkan angka nominal yang valid.",
            "min_value": "Nominal harus lebih dari 0.",
        },
        widget=forms.TextInput(
            attrs={
                "inputmode": "numeric",
                "placeholder": "Contoh: 25.000",
                "autocomplete": "off",
            }
        ),
    )

    class Meta:
        model = Expense
        fields = ["title", "amount", "category", "date", "note"]
        widgets = {
            "title": forms.TextInput(
                attrs={
                    "placeholder": "Contoh: Makan siang warteg, Bensin motor",
                    "autocomplete": "off",
                }
            ),
            "date": forms.DateInput(
                format="%Y-%m-%d",
                attrs={"type": "date"},
            ),
            "note": forms.Textarea(
                attrs={
                    "rows": 3,
                    "placeholder": "Tambahkan catatan singkat (opsional)...",
                }
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if not self.instance.pk and not self.is_bound:
            self.initial.setdefault("date", timezone.localdate().strftime("%Y-%m-%d"))
            self.initial.setdefault("category", Expense.Category.MAKANAN)


class IncomeForm(forms.ModelForm):
    amount = RupiahIntegerField(
        label="Nominal Uang Masuk (Rp)",
        min_value=1,
        error_messages={
            "required": "Nominal uang wajib diisi.",
            "invalid": "Masukkan angka nominal yang valid.",
            "min_value": "Nominal uang masuk harus lebih dari 0.",
        },
        widget=forms.TextInput(
            attrs={
                "inputmode": "numeric",
                "placeholder": "Contoh: 250.000",
                "autocomplete": "off",
            }
        ),
    )

    class Meta:
        model = Income
        fields = ["title", "amount", "date", "note"]
        widgets = {
            "title": forms.TextInput(
                attrs={
                    "placeholder": "Contoh: Uang Saku Mingguan, Transfer Orang Tua",
                    "autocomplete": "off",
                }
            ),
            "date": forms.DateInput(
                format="%Y-%m-%d",
                attrs={"type": "date"},
            ),
            "note": forms.Textarea(
                attrs={
                    "rows": 2,
                    "placeholder": "Catatan tambahan (opsional)...",
                }
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if not self.instance.pk and not self.is_bound:
            self.initial.setdefault("title", "Uang Saku Mingguan")
            self.initial.setdefault("date", timezone.localdate().strftime("%Y-%m-%d"))


class BalanceAdjustForm(forms.Form):
    target_balance = RupiahIntegerField(
        label="Uang Saya Sekarang (Rp)",
        min_value=0,
        error_messages={
            "required": "Nominal saldo sekarang wajib diisi.",
            "invalid": "Masukkan angka saldo yang valid.",
            "min_value": "Saldo tidak boleh kurang dari 0.",
        },
    )
    note = forms.CharField(required=False, max_length=250)


class DebtForm(forms.ModelForm):
    amount = RupiahIntegerField(
        label="Nominal (Rp)",
        min_value=1,
        error_messages={
            "required": "Nominal wajib diisi.",
            "invalid": "Masukkan angka nominal yang valid.",
            "min_value": "Nominal harus lebih dari 0.",
        },
        widget=forms.TextInput(
            attrs={
                "inputmode": "numeric",
                "placeholder": "Contoh: 25.000",
                "autocomplete": "off",
            }
        ),
    )

    class Meta:
        model = Debt
        fields = ["direction", "person_name", "amount", "date", "due_date", "note"]
        widgets = {
            "person_name": forms.TextInput(
                attrs={
                    "placeholder": "Contoh: Dimas, Budi",
                    "autocomplete": "off",
                }
            ),
            "date": forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
            "due_date": forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
            "note": forms.Textarea(
                attrs={
                    "rows": 2,
                    "placeholder": "Contoh: Talangin makan siang, ongkos parkir",
                }
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["due_date"].required = False
        if not self.instance.pk and not self.is_bound:
            self.initial.setdefault("date", timezone.localdate().strftime("%Y-%m-%d"))
            self.initial.setdefault("direction", Debt.Direction.PIUTANG)


class LoginForm(AuthenticationForm):
    username = forms.CharField(
        label="Username",
        widget=forms.TextInput(
            attrs={
                "placeholder": "Masukkan username",
                "autocomplete": "username",
                "autofocus": True,
            }
        ),
    )
    password = forms.CharField(
        label="Password",
        strip=False,
        widget=forms.PasswordInput(
            attrs={
                "placeholder": "Masukkan password",
                "autocomplete": "current-password",
            }
        ),
    )

    error_messages = {
        "invalid_login": "Username atau password tidak cocok.",
        "inactive": "Akun ini sedang tidak aktif.",
    }


class RegisterForm(UserCreationForm):
    first_name = forms.CharField(
        label="Nama panggilan",
        required=False,
        max_length=80,
        widget=forms.TextInput(
            attrs={
                "placeholder": "Contoh: Imam",
                "autocomplete": "given-name",
            }
        ),
    )
    email = forms.EmailField(
        label="Email",
        required=False,
        widget=forms.EmailInput(
            attrs={
                "placeholder": "nama@email.com (opsional)",
                "autocomplete": "email",
            }
        ),
    )

    class Meta:
        model = User
        fields = ("username", "first_name", "email", "password1", "password2")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["username"].label = "Username"
        self.fields["username"].widget.attrs.update(
            {
                "placeholder": "Huruf kecil, angka, tanpa spasi",
                "autocomplete": "username",
                "autofocus": True,
            }
        )
        self.fields["password1"].label = "Password"
        self.fields["password1"].widget.attrs.update(
            {
                "placeholder": "Minimal 8 karakter",
                "autocomplete": "new-password",
            }
        )
        self.fields["password2"].label = "Ulangi password"
        self.fields["password2"].widget.attrs.update(
            {
                "placeholder": "Ketik ulang password",
                "autocomplete": "new-password",
            }
        )


