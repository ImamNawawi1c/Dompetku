def format_rupiah(amount) -> str:
    """Ubah angka menjadi format Rupiah, mis. 1500000 -> 'Rp 1.500.000'."""
    if amount is None:
        return "-"
    sign = "-" if amount < 0 else ""
    formatted = f"{abs(int(amount)):,}".replace(",", ".")
    return f"{sign}Rp {formatted}"