"""Bake the pinned CC0 glTF into Himmelsflut joint tracks. See docs/bewegung.md."""

import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial.transform import Rotation as R, Slerp


# This importer handles the two pinned files, not arbitrary glTF input.
def checked(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected file: {path}")
    return data


src = Path(sys.argv[1])
g = json.loads(
    checked(src, "0ff075c7ad6855c5c2c37a171592ee8f0d6ab2f58259e2be77a9b63dd8027765")
)
binData = checked(
    src.with_suffix(".bin"),
    "6e65377d81558333c4093dbb144a48fd19019343d82b1a3a7992a98ec0e0543c",
)
ids = {n["name"].replace("DEF-", ""): i for i, n in enumerate(g["nodes"])}


def read(index):
    a = g["accessors"][index]
    v = g["bufferViews"][a["bufferView"]]
    return (
        np.frombuffer(
            binData,
            dtype="<f4",
            count=a["count"] * {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]],
            offset=v["byteOffset"] + a.get("byteOffset", 0),
        )
        .reshape(a["count"], -1)
        .astype(float)
    )


def sample(name):
    action = next(c for c in g["animations"] if c["name"] == name)
    end = max(read(s["input"])[-1, 0] for s in action["samplers"])
    time = np.linspace(0, end, round(end * 24) + 1)
    tracks = {}
    for channel in action["channels"]:
        node = channel["target"]["node"]
        attribute = channel["target"]["path"]
        sampler = action["samplers"][channel["sampler"]]
        at = read(sampler["input"])[:, 0]
        val = read(sampler["output"])
        t = time.clip(at[0], at[-1])
        if sampler["interpolation"] == "STEP":
            val = val[np.searchsorted(at, t, side="right") - 1]
        elif attribute == "rotation":
            val = Slerp(at, R.from_quat(val))(t).as_quat()
        else:
            val = np.array([np.interp(t, at, v) for v in val.T]).T
        tracks[node, attribute] = val
    P, Q = {}, {}

    def recurse(i, parent):
        tr = np.tile(np.eye(4), (len(time), 1, 1))
        tr[:, :3, 3] = tracks[i, "translation"]
        tr[:, :3, :3] = (
            R.from_quat(tracks[i, "rotation"]).as_matrix()
            * tracks[i, "scale"][:, None, :]
        )
        m = parent @ tr
        name = g["nodes"][i]["name"].replace("DEF-", "")
        P[name] = m[:, :3, 3]
        Q[name] = R.from_matrix(m[:, :3, :3])
        for child in g["nodes"][i].get("children", []):
            recurse(child, m)

    recurse(ids["root"], np.eye(4))
    return P, Q


def unit(v):
    lengths = np.linalg.norm(v, axis=1, keepdims=True)
    assert np.min(lengths) > 0.00001
    return v / lengths


def basis(right, up):
    front = unit(np.cross(right, up))
    up = unit(up)
    return R.from_matrix(np.stack([np.cross(up, front), up, front], axis=2))


def retarget(name):
    # Object space from full source FK. Both rigs face +Z, but our right
    # hand is on +X. Rebuild right-handed joint frames after reflection.
    p, q = sample(name)
    for position in p.values():
        position[:, 0] *= -1
    hip = (p["thigh.L"] + p["thigh.R"]) / 2
    across = p["thigh.R"] - p["thigh.L"]
    yaw = np.arctan2(-across[:, 2], across[:, 0])
    roll = np.arcsin(unit(across)[:, 1])
    pelvis = R.from_euler("YZ", np.column_stack((yaw, roll)))
    torso = basis(p["upper_arm.R"] - p["upper_arm.L"], p["neck"] - hip)
    # A single lumbar joint replaces three spine segments. Head uses the
    # bind-to-current rotation, preserving the global gaze independently.
    mirror = np.diag([-1, 1, 1])
    head = R.from_matrix(
        mirror @ (q["head"] * rest["head"][0].inv()).as_matrix() @ mirror
    )
    cols = [
        hip,
        yaw,
        roll,
        (pelvis.inv() * torso).as_euler("YXZ"),
        (torso.inv() * head).as_euler("YXZ"),
    ]

    for side in ["L", "R"]:
        # The target has straight hanging arms in bind pose. Aim -Y from
        # shoulder to elbow and align +Z with the elbow flexion plane.
        upper = unit(p["forearm." + side] - p["upper_arm." + side])
        lower = unit(p["hand." + side] - p["forearm." + side])
        x = unit(np.cross(-upper, lower))
        arm = basis(x, -upper)
        elbow = -np.arccos(np.clip((upper * lower).sum(axis=1), -1, 1))
        cols.extend([(torso.inv() * arm).as_quat(canonical=True), elbow])
        # Ensure the flex axis also reconstructs the source forearm.
        forearm = (arm * R.from_euler("x", elbow[:, None])).apply([0, -1, 0])
        assert np.max(np.abs(forearm - lower)) < 1e-5

    for side in ["L", "R"]:
        # Bake end effectors. The runtime fits the two different length
        # leg segments to the animated targets and the local ground plane.
        foot = p["foot." + side]
        toe = unit(p["toe." + side] - foot)
        # A lifted heel can swing past vertical. Preserve pitch through this
        # pole instead of turning the entire knee 180 degrees in yaw.
        toe_yaw = np.arctan2(toe[:, 0], np.abs(toe[:, 2]) + 0.06)
        pitch = np.arcsin(-toe[:, 1])
        pitch = np.where(toe[:, 2] < 0, np.pi - pitch, pitch) - rest_pitch
        cols.extend([foot, toe_yaw, pitch])
    result = np.column_stack(cols)
    assert result.shape[1] == 31 and np.all(np.isfinite(result))
    return np.rint(result * 1000).astype(int).tolist()


neutral, rest = sample("A_TPose")
rest_pitch = np.arcsin(-unit(neutral["toe.R"] - neutral["foot.R"])[0, 1])
clips = {
    "idle": "Idle_Loop",
    "walk": "Walk_Loop",
    "jog": "Jog_Fwd_Loop",
    "sprint": "Sprint_Loop",
    "jump": "Jump_Start",
    "float": "Jump_Loop",
    "land": "Jump_Land",
    "hurt": "Hit_Chest",
}
if "--crew" in sys.argv:
    clips = {
        "hunch": "Crouch_Idle_Loop",
        "creep": "Crouch_Fwd_Loop",
        "march": "Walk_Formal_Loop",
        "cross": "Punch_Cross",
        "jab": "Punch_Jab",
        "brace": "Push_Loop",
        "headHit": "Hit_Head",
        "collapse": "Death01",
    }
print("{")
for i, (key, name) in enumerate(clips.items()):
    print('  "' + key + '": [')
    print(
        ",\n".join(
            "    " + json.dumps(frame, separators=(",", ":"))
            for frame in retarget(name)
        )
    )
    print("  ]" + ("," if i < len(clips) - 1 else ""))
print("}")
