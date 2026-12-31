# [CALIBRATED ESTIMATE] read off photos and fitted to YT's leverage chart; see docs/DECISIONS_AND_RISKS.md
import numpy as np
# Read off side-on photos, then adjusted by <= 6 mm to match YT's MX leverage curve.
P = {k: np.array(v, float) for k, v in dict(
    M=(-21.9, 58.8),     # chainstay main pivot
    H=(-355.5, -13.5),   # Horst pivot
    S=(-30.5, 176.0),    # seatstay - rocker pivot
    R=(33.2, 165.9),     # rocker - frame pivot
    U=(-25.0, 212.9),    # seatstay - shock clevis pivot (rigid with the seatstay)
    F=(240.1, 332.5),    # shock front mount
).items()}
