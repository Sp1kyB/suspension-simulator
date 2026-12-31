"""Planar Horst-link (V4L) solver. mm, origin at BB, +x forward, +z up.

Four-bar: chainstay M-H, seatstay H-S, rocker R-S, frame M-R. The shock clevis pivots on the
seatstay at U (rigid with H-S) and runs in line with the shock to the front mount F, so the
shock length plus clevis is the distance F-U.
`python kin.py` re-runs the pivot fit against YT's MX leverage curve.
"""
import numpy as np
from scipy.optimize import least_squares

import pivots

A0 = np.array([-432.8, 12.0])           # rear axle: chainstay 433, 12 above BB
EYE, STROKE = 230.0, 65.0
CLEVIS = float(np.linalg.norm(pivots.P["F"] - pivots.P["U"])) - EYE

PHOTO = dict(M=(-21, 53), H=(-356, -11), S=(-30, 177.5), R=(32.5, 164), U=(-25.5, 214),
             F=(239, 335))              # read off side-on photos
KEYS = list(PHOTO)
# YT "Leverage Ratio MX" chart, Capra Mk3 MX: wheel travel mm, ratio (read by eye)
CURVE_T = np.array([0, 10, 20, 40, 60, 80, 100, 120, 140, 160, 170.0])
CURVE_L = np.array([3.47, 3.31, 3.18, 2.955, 2.765, 2.61, 2.48, 2.37, 2.275, 2.20, 2.17])


def rot(v, a):
    c, s = np.cos(a), np.sin(a)
    return np.array([c * v[0] - s * v[1], s * v[0] + c * v[1]])


def circle_x(c0, r0, c1, r1, near):
    d = np.linalg.norm(c1 - c0)
    a = (r0**2 - r1**2 + d**2) / (2 * d)
    h2 = r0**2 - a**2
    if h2 < 0:
        return None
    p = c0 + a * (c1 - c0) / d
    n = np.array([-(c1 - c0)[1], (c1 - c0)[0]]) / d
    q = [p + np.sqrt(h2) * n, p - np.sqrt(h2) * n]
    return min(q, key=lambda z: np.linalg.norm(z - near))


def sweep(P, travel=170.0, step=0.005):
    """Drive the chainstay until the axle has risen `travel`. Returns (states, reached)."""
    M, H, S, R, U, F = (P[k] for k in KEYS)
    lHS, lRS = np.linalg.norm(S - H), np.linalg.norm(S - R)

    def state(th, sprev):
        h = M + rot(H - M, th)
        s = circle_x(h, lHS, R, lRS, sprev)
        if s is None:
            return None
        psi = np.arctan2(*(s - h)[::-1]) - np.arctan2(*(S - H)[::-1])
        a = h + rot(A0 - H, psi)                      # axle and U ride on the seatstay
        u = h + rot(U - H, psi)
        phi = np.arctan2(*(s - R)[::-1]) - np.arctan2(*(S - R)[::-1])
        return dict(th=th, H=h, S=s, A=a, U=u, phi=phi, psi=psi,
                    length=np.linalg.norm(F - u), rise=a[1] - A0[1])

    out, s, th = [], S, 0.0
    while True:
        st = state(th, s)
        if st is None or (out and st["rise"] <= out[-1]["rise"]):
            return out, False
        if st["rise"] >= travel:
            lo, hi = out[-1]["th"], th
            for _ in range(30):
                mid = (lo + hi) / 2
                lo, hi = (mid, hi) if state(mid, s)["rise"] < travel else (lo, mid)
            out.append(state(hi, s))
            return out, True
        out.append(st)
        s, th = st["S"], th - step


def lr_curve(out):
    rise = np.array([o["rise"] for o in out])
    comp = out[0]["length"] - np.array([o["length"] for o in out])
    return (rise[1:] + rise[:-1]) / 2, np.diff(rise) / np.diff(comp), rise, comp


def unpack(x):
    return {k: np.array(x[2 * i:2 * i + 2]) for i, k in enumerate(KEYS)}


def fit(tol=5.0):
    x0 = np.concatenate([PHOTO[k] for k in KEYS]).astype(float)

    def residuals(x):
        out, ok = sweep(unpack(x))
        if not ok or len(out) < 10:
            return np.full(len(CURVE_T) + 1 + len(x0), 1e3)
        mid, lr, _, comp = lr_curve(out)
        want = np.linspace(3, 167, len(CURVE_T))
        r = list((np.interp(want, mid, lr) - np.interp(want, CURVE_T, CURVE_L)) / 0.04)
        r.append((comp[-1] - STROKE) / 0.5)
        r += list((x - x0) / tol)          # stay near what the photos show
        return np.array(r)

    return unpack(least_squares(residuals, x0, x_scale=5, diff_step=1e-5, max_nfev=200).x)


if __name__ == "__main__":
    for key, value in fit().items():
        print(key, np.round(value, 1))
