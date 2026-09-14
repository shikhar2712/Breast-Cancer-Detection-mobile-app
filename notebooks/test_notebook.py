"""Exercise the notebook's real cells against a synthetic MedThinkVQA stand-in.

HuggingFace is unreachable from this sandbox, so the dataset and both backbones are
replaced with tiny locally-constructed equivalents. Everything else -- normalisation,
the collator, the visual-prefix splice, the training loop, the metrics -- is the
notebook's own code, exec'd from the source file.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

HERE = Path(__file__).parent
SRC = HERE / "medthinkvqa_finetune.py"
WORK = HERE / "_testwork"


def cells(src: str):
    out, kind, buf = [], None, []
    def flush():
        if kind == "code" and "\n".join(buf).strip():
            out.append("\n".join(buf))
    for line in src.splitlines():
        if line.startswith("# %% [markdown]"):
            flush(); kind, buf = "markdown", []
        elif line.startswith("# %%"):
            flush(); kind, buf = "code", []
        elif kind is not None:
            buf.append(line)
    flush()
    return out


CODE = cells(SRC.read_text())


def cell(marker: str) -> str:
    hits = [c for c in CODE if marker in c]
    assert len(hits) == 1, f"marker {marker!r} matched {len(hits)} cells"
    return hits[0]


# ---------------------------------------------------------------- synthetic data
DIAGNOSES = [
    "Anti-synthetase syndrome", "Rheumatoid arthritis", "Systemic sclerosis",
    "Dermatomyositis", "Mixed connective tissue disease", "Pulmonary embolism",
    "Acute pancreatitis", "Glioblastoma", "Renal cell carcinoma", "Osteosarcoma",
]
CHAPTERS = ["Chapter XIII - Musculoskeletal", "Chapter II - Neoplasms", "Chapter X - Respiratory"]


def make_rows(n: int, seed: int, img_root: Path, options_as_json: bool = False):
    rng = random.Random(seed)
    rows = []
    for i in range(n):
        opts = rng.sample(DIAGNOSES, 5)
        correct_idx = rng.randrange(5)
        letters = ["A", "B", "C", "D", "E"]
        n_img = rng.randint(0, 6)
        row = {
            "title": f"Case number {10000 + seed * 1000 + i}",
            "CLINICAL_HISTORY": f"A {rng.randint(18, 88)}-year-old presented with "
                                f"{rng.choice(['pain', 'swelling', 'fever', 'dyspnoea'])} "
                                f"for {rng.randint(1, 36)} months. " * rng.randint(1, 6),
            "IMAGING_FINDINGS": "MRI demonstrated diffuse interstitial oedema. " * 3,
            "discussion": "LEAKY ANSWER TEXT -- must never reach the model. " * 2,
            "correct_answer": letters[correct_idx],
            "correct_answer_text": opts[correct_idx],
            "ICD Chapter": rng.choice(CHAPTERS),
            "ICD Block": "M30-M36",
            "ICD Category": "M33",
            "is_longitudinal": rng.random() < 0.3,
            "timepoint_count": 1,
            "interval_text": "",
            "image_count": n_img,
        }
        opt_map = {letters[k]: opts[k] for k in range(5)}
        row["options"] = json.dumps(opt_map) if options_as_json else opt_map
        for k in range(1, 50):
            has = k <= n_img
            case_dir = f"case{10000 + seed * 1000 + i}"
            row[f"image_{k:02d}_id"] = f"id{k}" if has else None
            row[f"image_{k:02d}_path"] = f"images/{case_dir}/id{k}.jpg" if has else None
            row[f"image_{k:02d}_caption"] = "LEAKY CAPTION" if has else None
            row[f"image_{k:02d}_modality"] = "MRI" if has else None
            row[f"image_{k:02d}_sub_modality"] = "Conventional MRI" if has else None
        rows.append(row)
        # Write the referenced JPEGs, plus deliberately skip one to exercise the
        # unreadable-file path.
        for k in range(1, n_img + 1):
            p = img_root / f"images/{case_dir}/id{k}.jpg"
            if i == 0 and k == 1:
                continue
            p.parent.mkdir(parents=True, exist_ok=True)
            Image.new("RGB", (48, 40), (rng.randrange(255), 90, 120)).save(p, "JPEG")
    return rows


def build_tokenizer(vocab_dir: Path):
    from transformers import BertTokenizer
    words = {"[PAD]", "[UNK]", "[CLS]", "[SEP]", "[MASK]"}
    corpus = " ".join(DIAGNOSES + CHAPTERS).lower().split()
    corpus += "a year old presented with pain swelling fever dyspnoea for months clinical history".split()
    corpus += "mri demonstrated diffuse interstitial oedema imaging findings".split()
    ordered = ["[PAD]", "[UNK]", "[CLS]", "[SEP]", "[MASK]"]
    for w in corpus:
        w = "".join(ch for ch in w if ch.isalnum())
        if w and w not in words:
            words.add(w); ordered.append(w)
    for d in "0123456789":
        if d not in words:
            words.add(d); ordered.append(d)
    vocab_dir.mkdir(parents=True, exist_ok=True)
    vp = vocab_dir / "vocab.txt"
    vp.write_text("\n".join(ordered) + "\n")
    return BertTokenizer(vocab_file=str(vp), do_lower_case=True)


def build_tiny_bert(vocab_size: int):
    from transformers import BertConfig, BertModel
    return BertModel(BertConfig(
        vocab_size=vocab_size, hidden_size=32, num_hidden_layers=2,
        num_attention_heads=2, intermediate_size=64, max_position_embeddings=512,
    ))


def build_tiny_vision():
    from transformers import SiglipVisionConfig, SiglipVisionModel, SiglipImageProcessor
    m = SiglipVisionModel(SiglipVisionConfig(
        hidden_size=24, num_hidden_layers=1, num_attention_heads=2,
        intermediate_size=48, image_size=32, patch_size=16,
    ))
    proc = SiglipImageProcessor(size={"height": 32, "width": 32})
    return proc, m


# ---------------------------------------------------------------- harness
def make_ns(name: str) -> dict:
    """A real module namespace -- @dataclass needs sys.modules[cls.__module__]."""
    import types
    mod = types.ModuleType(name)
    sys.modules[name] = mod
    return mod.__dict__


def patch_transformers(tokenizer, text_model_factory):
    import transformers
    transformers.AutoTokenizer.from_pretrained = lambda *a, **k: tokenizer
    transformers.AutoModel.from_pretrained = lambda *a, **k: text_model_factory()


def run():
    import shutil
    if WORK.exists():
        shutil.rmtree(WORK)
    WORK.mkdir(parents=True)
    img_root = WORK / "imgs"
    ns = make_ns("nbtest")
    tok = build_tokenizer(WORK / "tok")
    patch_transformers(tok, lambda: build_tiny_bert(tok.vocab_size))

    # --- config, patched for a tiny CPU run -------------------------------------
    exec(cell("class Config"), ns)
    cfg = ns["cfg"]
    cfg.cache_dir = str(WORK / "cache")
    cfg.epochs, cfg.batch_size, cfg.grad_accum = 2, 4, 2
    cfg.max_images, cfg.max_length, cfg.num_workers = 4, 96, 0
    cfg.vision_batch_size = 8
    cfg.train_split, cfg.eval_split = "train", "test"

    exec(cell("def set_seed"), ns)
    assert ns["device"].type in ("cpu", "cuda")

    # --- synthetic dataset in place of load_dataset -----------------------------
    from datasets import Dataset, DatasetDict
    train_rows = make_rows(48, seed=1, img_root=img_root)
    test_rows = make_rows(24, seed=2, img_root=img_root, options_as_json=True)
    ns["raw"] = DatasetDict({
        "train": Dataset.from_list(train_rows),
        "test": Dataset.from_list(test_rows),
    })
    ns["IMAGE_COL_RE"] = __import__("re").compile(r"^image_(\d+)$")
    ns["embedded_image_cols"] = []

    # --- section 5: normalisation ----------------------------------------------
    exec(cell("def parse_options"), ns)
    train_cases, eval_cases = ns["train_cases"], ns["eval_cases"]
    assert len(train_cases) == 48, len(train_cases)
    assert len(eval_cases) == 24, len(eval_cases)          # JSON-string options parsed
    for c in train_cases + eval_cases:
        assert len(c["options"]) == 5
        assert 0 <= c["label"] < 5
    # label must point at the right text, and leaky fields must be absent
    for c, r in zip(train_cases, train_rows):
        assert c["options"][c["label"]] == r["correct_answer_text"], "label/text mismatch"
        assert "LEAKY" not in c["context"], "discussion or caption leaked into context"
        assert r["CLINICAL_HISTORY"].strip()[:40] in c["context"]
        assert "MRI demonstrated" not in c["context"], "IMAGING_FINDINGS leaked at default cfg"
        assert len(c["image_paths"]) == min(r["image_count"], cfg.max_images)
    print(f"  ok  normalisation: {len(train_cases)} train / {len(eval_cases)} eval cases")

    # --- section 7: image features (tiny vision model, real JPEG loading) --------
    ns["IMAGE_ROOT"] = img_root
    vision_defs = cell("def load_vision_backbone").split("if cfg.use_images:")[0]
    exec(vision_defs, ns)
    proc, vis = build_tiny_vision()
    ns["load_vision_backbone"] = lambda name: (proc, vis)
    feats, path_to_idx = ns["compute_image_features"]()
    n_unique = len({p for c in train_cases + eval_cases for p in c["image_paths"]})
    assert feats.shape == (n_unique, 24), feats.shape
    assert feats.dtype == np.float16
    missing = img_root / "images/case11000/id1.jpg"
    assert not missing.exists()
    assert np.allclose(feats[path_to_idx["images/case11000/id1.jpg"]], 0), \
        "unreadable image should encode to zeros"
    assert not np.allclose(feats[path_to_idx["images/case11001/id1.jpg"]], 0)
    print(f"  ok  vision cache: {feats.shape}, unreadable file zeroed")

    # cache round-trip
    feats2, map2 = ns["compute_image_features"]()
    assert np.array_equal(feats, feats2) and map2 == path_to_idx
    print("  ok  feature cache reloads identically")

    ns["IMG_FEATS"], ns["PATH_TO_IDX"] = feats, path_to_idx
    ns["IMG_DIM"] = feats.shape[1]

    # --- section 8: dataset + collator ------------------------------------------
    exec(cell("class MedThinkVQADataset"), ns)
    b = ns["_b"]
    B, n_opt = cfg.batch_size, 5
    assert b["input_ids"].shape[:2] == (B, n_opt), b["input_ids"].shape
    assert b["input_ids"].shape[2] <= cfg.max_length - cfg.max_images
    assert b["image_feats"].shape == (B, cfg.max_images, 24)
    assert b["labels"].shape == (B,) and b["option_mask"].all()
    assert "token_type_ids" in b, "BERT-family tokenizer should yield token_type_ids"
    print(f"  ok  collator: ids {tuple(b['input_ids'].shape)}, "
          f"imgs {tuple(b['image_feats'].shape)}")

    # option shuffling must relabel consistently
    ds_tr = ns["train_ds"]
    seen = set()
    for _ in range(30):
        item = ds_tr[0]
        seen.add(item["options"][item["label"]])
    assert len(seen) == 1, f"shuffling broke the label: {seen}"
    assert seen.pop() == train_cases[0]["options"][train_cases[0]["label"]]
    print("  ok  option shuffling keeps the label on the right text")

    # --- section 9: model -------------------------------------------------------
    exec(cell("class VisualPrefixMultipleChoice"), ns)  # builds `model` via AutoTextModel
    print("  ok  model built")
    return ns, b


def check_model_and_training(ns, b):
    cfg = ns["cfg"]
    model = ns["model"]

    # visual prefix must actually lengthen the sequence the encoder sees
    seen = {}
    real_encoder = model.encoder
    class Spy(torch.nn.Module):
        def __init__(self, inner): super().__init__(); self.inner = inner
        @property
        def config(self): return self.inner.config
        def get_input_embeddings(self): return self.inner.get_input_embeddings()
        def forward(self, **kw):
            seen["len"] = (kw["inputs_embeds"].shape[1] if "inputs_embeds" in kw
                           else kw["input_ids"].shape[1])
            seen["mask"] = kw["attention_mask"].shape[1]
            seen["tt"] = kw["token_type_ids"].shape[1] if "token_type_ids" in kw else None
            return self.inner(**kw)
    model.encoder = Spy(real_encoder)
    loss, logits = model(
        input_ids=b["input_ids"], attention_mask=b["attention_mask"],
        token_type_ids=b.get("token_type_ids"), image_feats=b["image_feats"],
        image_mask=b["image_mask"], labels=b["labels"], option_mask=b["option_mask"])
    model.encoder = real_encoder

    text_len = b["input_ids"].shape[2]
    assert seen["len"] == text_len + cfg.max_images, (seen["len"], text_len)
    assert seen["mask"] == seen["len"] == seen["tt"], seen
    assert logits.shape == (cfg.batch_size, 5)
    assert torch.isfinite(loss) and loss.item() > 0
    print(f"  ok  visual prefix: {text_len} text tokens -> {seen['len']} with "
          f"{cfg.max_images} image tokens; mask and token_type_ids kept in step")

    # Invariance checks need eval mode -- dropout alone would make two forwards differ.
    model.eval()
    fwd = lambda **kw: model(
        input_ids=b["input_ids"], attention_mask=b["attention_mask"],
        token_type_ids=b.get("token_type_ids"), option_mask=b["option_mask"], **kw)[1]

    with torch.no_grad():
        assert torch.allclose(fwd(image_feats=b["image_feats"], image_mask=b["image_mask"]),
                              fwd(image_feats=b["image_feats"], image_mask=b["image_mask"])), \
            "forward is not deterministic in eval mode"

        # (a) with every image slot masked, image content must not matter at all
        zero_mask = torch.zeros_like(b["image_mask"])
        assert torch.allclose(fwd(image_feats=b["image_feats"], image_mask=zero_mask),
                              fwd(image_feats=torch.randn_like(b["image_feats"]),
                                  image_mask=zero_mask), atol=1e-5), \
            "fully masked image slots still leaked into the logits"

        # (b) with a real mask, perturbing only the *masked* slots must change nothing,
        #     while perturbing a kept slot must
        mask = b["image_mask"]
        assert mask.any() and (~mask).any(), "test batch needs both kept and padded slots"
        perturbed = b["image_feats"].clone()
        perturbed[~mask] = torch.randn_like(perturbed[~mask])
        assert torch.allclose(fwd(image_feats=b["image_feats"], image_mask=mask),
                              fwd(image_feats=perturbed, image_mask=mask), atol=1e-5), \
            "padded image slots leaked into the logits"

        kept = b["image_feats"].clone()
        kept[mask] = kept[mask] + 5.0
        assert not torch.allclose(fwd(image_feats=b["image_feats"], image_mask=mask),
                                  fwd(image_feats=kept, image_mask=mask), atol=1e-4), \
            "unmasked image slots had no effect -- images are not reaching the encoder"
    print("  ok  padded image slots inert; unmasked ones do move the logits")

    # padded options must be unpickable
    om = b["option_mask"].clone(); om[:, 4] = False
    with torch.no_grad():
        l_pad = fwd(image_feats=b["image_feats"], image_mask=b["image_mask"])
        l_pad = model(input_ids=b["input_ids"], attention_mask=b["attention_mask"],
                      token_type_ids=b.get("token_type_ids"), image_feats=b["image_feats"],
                      image_mask=b["image_mask"], option_mask=om)[1]
    assert (l_pad.argmax(-1) != 4).all(), "masked option slot was still selected"
    print("  ok  padded option slots masked out of the argmax")

    # gradients must reach both the encoder and the new modules
    model.train()
    loss, _ = model(
        input_ids=b["input_ids"], attention_mask=b["attention_mask"],
        token_type_ids=b.get("token_type_ids"), image_feats=b["image_feats"],
        image_mask=b["image_mask"], labels=b["labels"], option_mask=b["option_mask"])
    loss.backward()
    grads = {n: (p.grad is not None and p.grad.abs().sum().item() > 0)
             for n, p in model.named_parameters() if p.requires_grad}
    assert grads.get("vis_proj.0.weight"), "no gradient into the image projection"
    assert grads.get("scorer.weight"), "no gradient into the scorer"
    assert any(v for k, v in grads.items() if k.startswith("encoder.encoder.layer")), \
        "no gradient into the text encoder"
    model.zero_grad(set_to_none=True)
    print("  ok  gradients reach encoder, projection and scorer")

    # --- section 10: optimiser + full training loop -----------------------------
    exec(cell("def build_optimizer"), ns)
    history, best = ns["history"], ns["best_acc"]
    assert len(history) == cfg.epochs
    assert all("eval_acc" in h for h in history)
    assert 0.0 <= best <= 1.0
    # The schedule has decayed "lr" to 0 by the last step; "initial_lr" is what the
    # two param groups were configured with.
    lr_groups = {g["initial_lr"] for g in ns["optimizer"].param_groups}
    assert lr_groups == {cfg.lr_encoder, cfg.lr_head}, lr_groups
    assert all(g["lr"] <= g["initial_lr"] for g in ns["optimizer"].param_groups)
    assert (ns["CACHE"] / "best_model.pt").exists()
    print(f"  ok  training loop: {len(history)} epochs, best acc {best:.1%}, "
          f"checkpoint saved, 2 LR groups")

    # --- section 11 + 12: metrics and artefacts ---------------------------------
    exec(cell("def breakdown"), ns)
    assert 0.0 <= ns["acc"] <= 1.0
    exec(cell("run_results.json"), ns)
    saved = json.loads((ns["CACHE"] / "run_results.json").read_text())
    assert len(saved["predictions"]) == len(ns["eval_cases"])
    assert saved["predictions"][0]["pred"] in list("ABCDE")
    assert abs(saved["accuracy"] - ns["acc"]) < 1e-9
    print(f"  ok  results written: {len(saved['predictions'])} predictions, "
          f"acc {saved['accuracy']:.1%}")


def check_text_only():
    """Same pipeline with use_images=False must still run."""
    ns = make_ns("nbtest2")
    tok = build_tokenizer(WORK / "tok")
    patch_transformers(tok, lambda: build_tiny_bert(tok.vocab_size))
    exec(cell("class Config"), ns)
    cfg = ns["cfg"]
    cfg.cache_dir = str(WORK / "cache_text")
    cfg.use_images = False
    cfg.epochs, cfg.batch_size, cfg.grad_accum = 1, 4, 1
    cfg.max_length, cfg.num_workers = 96, 0
    exec(cell("def set_seed"), ns)

    from datasets import Dataset, DatasetDict
    ns["raw"] = DatasetDict({
        "train": Dataset.from_list(make_rows(16, seed=3, img_root=WORK / "imgs2")),
        "test": Dataset.from_list(make_rows(8, seed=4, img_root=WORK / "imgs2")),
    })
    ns["IMAGE_COL_RE"] = __import__("re").compile(r"^image_(\d+)$")
    exec(cell("def parse_options"), ns)

    ns["IMG_FEATS"], ns["PATH_TO_IDX"], ns["IMG_DIM"] = None, {}, 0
    exec(cell("class MedThinkVQADataset"), ns)
    assert ns["N_VIS"] == 0
    assert "image_feats" not in ns["_b"]
    exec(cell("class VisualPrefixMultipleChoice"), ns)
    assert not ns["model"].use_images
    exec(cell("def build_optimizer"), ns)
    exec(cell("def breakdown"), ns)
    print(f"  ok  text-only path runs end-to-end (acc {ns['acc']:.1%})")


def check_option_parsing():
    ns = make_ns("nbtest3")
    exec(cell("class Config"), ns)
    exec(cell("def set_seed"), ns)
    ns["raw"], ns["IMAGE_COL_RE"] = {}, __import__("re").compile(r"^image_(\d+)$")
    body = cell("def parse_options").split("train_cases = build_cases")[0]
    exec(body, ns)
    po = ns["parse_options"]
    assert po({"A": "x", "B": "y"}) == (["A", "B"], ["x", "y"])
    assert po('{"A": "x", "B": "y"}') == (["A", "B"], ["x", "y"])
    assert po("{'A': 'x', 'B': 'y'}") == (["A", "B"], ["x", "y"])       # python-repr
    assert po(["x", "y", "z"]) == (["A", "B", "C"], ["x", "y", "z"])
    assert po({"A": "x", "B": "y", "C": None, "D": ""}) == (["A", "B"], ["x", "y"])
    assert po({"B": "y", "A": "x"}) == (["A", "B"], ["x", "y"])          # order-independent
    assert po(None) == ([], [])
    assert len(po({"A": "z" * 5000})[1][0]) == ns["MAX_OPTION_CHARS"]    # long option clipped
    print("  ok  option parsing: dict, JSON string, python-repr, list, nulls, clipping")


def check_no_token_type_ids():
    """RoBERTa/DeBERTa tokenizers omit token_type_ids -- that path must still work."""
    ns = make_ns("nbtest4")
    tok = build_tokenizer(WORK / "tok")

    class NoTypeIds:
        """Wraps the tokenizer and drops token_type_ids, like a RoBERTa tokenizer."""
        def __init__(self, inner): self.inner = inner
        def __getattr__(self, k): return getattr(self.inner, k)
        def __call__(self, *a, **kw):
            enc = self.inner(*a, **kw)
            enc.pop("token_type_ids", None)
            return enc

    wrapped = NoTypeIds(tok)
    patch_transformers(wrapped, lambda: build_tiny_bert(tok.vocab_size))

    exec(cell("class Config"), ns)
    cfg = ns["cfg"]
    cfg.cache_dir = str(WORK / "cache_nott")
    cfg.epochs, cfg.batch_size, cfg.grad_accum = 1, 4, 1
    cfg.max_images, cfg.max_length, cfg.num_workers = 3, 96, 0
    # also exercise the oracle-findings toggle
    cfg.context_fields = ["CLINICAL_HISTORY", "IMAGING_FINDINGS"]
    exec(cell("def set_seed"), ns)

    from datasets import Dataset, DatasetDict
    ns["raw"] = DatasetDict({
        "train": Dataset.from_list(make_rows(16, seed=5, img_root=WORK / "imgs3")),
        "test": Dataset.from_list(make_rows(8, seed=6, img_root=WORK / "imgs3")),
    })
    ns["IMAGE_COL_RE"] = __import__("re").compile(r"^image_(\d+)$")
    exec(cell("def parse_options"), ns)
    ctx = ns["train_cases"][0]["context"]
    assert "Clinical History:" in ctx and "Imaging Findings:" in ctx, ctx[:200]
    assert "LEAKY" not in ctx

    rng = np.random.default_rng(0)
    n_uniq = len({p for c in ns["train_cases"] + ns["eval_cases"] for p in c["image_paths"]})
    paths = sorted({p for c in ns["train_cases"] + ns["eval_cases"] for p in c["image_paths"]})
    ns["IMG_FEATS"] = rng.standard_normal((n_uniq, 16)).astype(np.float16)
    ns["PATH_TO_IDX"] = {p: i for i, p in enumerate(paths)}
    ns["IMG_DIM"] = 16

    exec(cell("class MedThinkVQADataset"), ns)
    assert "token_type_ids" not in ns["_b"], "stub tokenizer should have dropped them"
    exec(cell("class VisualPrefixMultipleChoice"), ns)
    loss, logits = ns["model"](
        input_ids=ns["_b"]["input_ids"], attention_mask=ns["_b"]["attention_mask"],
        token_type_ids=None, image_feats=ns["_b"]["image_feats"],
        image_mask=ns["_b"]["image_mask"], labels=ns["_b"]["labels"],
        option_mask=ns["_b"]["option_mask"])
    assert torch.isfinite(loss)
    exec(cell("def build_optimizer"), ns)
    exec(cell("def breakdown"), ns)
    print(f"  ok  no-token_type_ids encoder + IMAGING_FINDINGS context (acc {ns['acc']:.1%})")


if __name__ == "__main__":
    torch.manual_seed(0); random.seed(0); np.random.seed(0)
    print("== option parsing ==");        check_option_parsing()
    print("== full multimodal path ==");  ns, b = run()
    check_model_and_training(ns, b)
    print("== text-only path ==");        check_text_only()
    print("== encoder without token_type_ids =="); check_no_token_type_ids()
    print("\nALL CHECKS PASSED")
