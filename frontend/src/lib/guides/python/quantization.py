def quantize_block(numbers, bits=4):
    """Return a step number for each value, plus what is needed to undo it."""
    low, high = min(numbers), max(numbers)
    step = (high - low) / (2 ** bits - 1) or 1.0    # all the same? any step will do
    codes = [round((x - low) / step) for x in numbers]
    return codes, low, step


def restore_block(codes, low, step):
    return [low + c * step for c in codes]


def round_trip(numbers, bits=4, block=32):
    """Shrink a long list block by block, then turn it back."""
    out = []
    for i in range(0, len(numbers), block):
        out += restore_block(*quantize_block(numbers[i:i + block], bits))
    return out


def file_gb(billions, bits=4, block=32, scale_bits=32):
    """Each block also stores `low` and `step`, in 16 bits each."""
    return billions * (bits + scale_bits / block) / 8


block = [0.12, -0.30, 0.08, 0.45, -0.22, 0.03, -0.11, 0.29]
codes, low, step = quantize_block(block)
print(codes)                                                    # [8, 0, 8, 15, 2, 7, 4, 12]
print([round(x, 2) for x in restore_block(codes, low, step)])   # [0.1, -0.3, 0.1, 0.45, -0.2, 0.05, -0.1, 0.3]

print(file_gb(8, bits=16, scale_bits=0), "GB, then", file_gb(8), "GB")    # 16.0 GB, then 5.0 GB
