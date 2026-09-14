# %% [markdown]
# # MedThinkVQA — quick fine-tune of a pretrained model on a GPU server
#
# [MedThinkVQA](https://github.com/benluwang/MedThinkVQA) is a **5-way multiple-choice
# differential-diagnosis benchmark**: each case gives a clinical history, several
# radiology images, and five candidate diagnoses. 7,347 train / 720 test cases.
#
# This notebook fine-tunes a small pretrained stack on it and reports test accuracy:
#
# | Part | Default | Trained? |
# | --- | --- | --- |
# | Image encoder | `google/siglip-base-patch16-224` | **frozen**, features cached once |
# | Text encoder | `microsoft/BiomedNLP-BiomedBERT-base-uncased-abstract-fulltext` | fine-tuned |
# | Fusion | cached image vectors projected into the text encoder as a visual prefix | trained |
# | Head | linear scorer over `[CLS]`, softmax across the 5 options | trained |
#
# Each option is scored **by its text**, and cross-entropy is taken across the five
# scores — so the model never learns "the answer is usually C". Random = **20%**.
#
# Freezing the vision tower and caching its output is what makes this quick: images are
# encoded once, then every epoch is a text-encoder-only pass. On a single modern GPU
# budget a one-off ~15-30 min to download and embed the images, then a few minutes per
# epoch. The whole thing is well under an hour.
#
# ---
# ### Read before you train
#
# **Leakage.** Several dataset fields give the answer away. `IMAGING_FINDINGS` is a
# radiologist's written reading of the images, `discussion` is the worked solution, and
# `image_NN_caption` describes each image in diagnostic terms. `CONTEXT_FIELDS` below
# defaults to `CLINICAL_HISTORY` only — history + images, which is the honest setting.
# Adding `IMAGING_FINDINGS` measures something different (an *oracle-findings* upper
# bound) and will look much better; that is not a vision result. Never add `discussion`
# or the captions.
#
# **Licence.** The data is Eurorad-derived, CC BY-NC-SA 4.0, **research and education
# only**. Not a clinical device; not for diagnosis, treatment, or triage.

# %% [markdown]
# ## 1. Dependencies
#
# Skip this cell if your environment already has them.

# %%
# !pip install -q "torch>=2.1" "transformers>=4.41" "datasets>=2.19" "huggingface_hub>=0.23" pillow numpy tqdm

# %% [markdown]
# ## 2. Config
#
# Everything you are likely to change lives here.

# %%
from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class Config:
    # ---- data ----
    hf_repo: str = "bio-nlp-umass/MedThinkVQA"
    train_split: str = "train"
    eval_split: str = "test"
    cache_dir: str = "./mtv_cache"          # image features + checkpoints land here

    # Which text fields form the question context, in order.
    # "CLINICAL_HISTORY" alone = the honest multimodal setting.
    # Adding "IMAGING_FINDINGS" = oracle-findings upper bound, NOT a vision result.
    # Never add "discussion" or "image_NN_caption" -- those contain the answer.
    context_fields: List[str] = field(default_factory=lambda: ["CLINICAL_HISTORY"])

    # ---- models ----
    text_model: str = "microsoft/BiomedNLP-BiomedBERT-base-uncased-abstract-fulltext"
    vision_model: str = "google/siglip-base-patch16-224"

    # ---- images ----
    use_images: bool = True
    max_images: int = 8           # visual prefix length; also caps images encoded per case
    image_source: str = "auto"    # "auto" | "files" | "embedded" | "none"
    vision_batch_size: int = 64

    # ---- tokenisation ----
    max_length: int = 320         # total budget incl. the visual prefix

    # ---- optimisation ----
    epochs: int = 4
    batch_size: int = 8           # cases per step (each is 5 encoder sequences)
    grad_accum: int = 2
    lr_encoder: float = 2e-5
    lr_head: float = 1e-4
    weight_decay: float = 0.01
    warmup_ratio: float = 0.1
    max_grad_norm: float = 1.0
    dropout: float = 0.1
    shuffle_options: bool = True  # permute A-E each epoch; kills option-position priors
    amp: bool = True

    # ---- run control ----
    seed: int = 0
    num_workers: int = 4
    limit_train: Optional[int] = None   # e.g. 200 for a smoke test
    limit_eval: Optional[int] = None
    eval_every_epoch: bool = True


cfg = Config()

# Smoke test first (set to True): tiny subset, 1 epoch, no images. Proves the
# pipeline end-to-end in a couple of minutes before you commit to a real run.
SMOKE_TEST = False
if SMOKE_TEST:
    cfg.limit_train, cfg.limit_eval = 200, 100
    cfg.epochs, cfg.use_images = 1, False

cfg

# %% [markdown]
# ## 3. Imports and device

# %%
import json
import random
import re
import warnings
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Dataset
from tqdm.auto import tqdm

CACHE = Path(cfg.cache_dir)
CACHE.mkdir(parents=True, exist_ok=True)


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


set_seed(cfg.seed)

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# bf16 where the card supports it (Ampere+), else fp16 with a grad scaler.
if device.type == "cuda" and torch.cuda.is_bf16_supported():
    AMP_DTYPE = torch.bfloat16
else:
    AMP_DTYPE = torch.float16
USE_AMP = cfg.amp and device.type == "cuda"

print(f"device      : {device}")
if device.type == "cuda":
    print(f"gpu         : {torch.cuda.get_device_name(0)}")
    print(f"amp dtype   : {AMP_DTYPE}")
else:
    print("no CUDA visible -- this will be slow. Check nvidia-smi / CUDA_VISIBLE_DEVICES.")

# %% [markdown]
# ## 4. Load the dataset and look at what actually arrived
#
# The card documents the schema, but release layouts drift. This cell prints the real
# columns and the real repo file listing, so if anything below fails to resolve you can
# see exactly what you have rather than guessing.

# %%
from datasets import load_dataset
from huggingface_hub import HfApi, snapshot_download

raw = load_dataset(cfg.hf_repo)
print(raw)

IMAGE_COL_RE = re.compile(r"^image_(\d+)$")
first_split = cfg.train_split if cfg.train_split in raw else list(raw.keys())[0]
columns = list(raw[first_split].column_names)

embedded_image_cols = sorted(c for c in columns if IMAGE_COL_RE.match(c))
text_cols = [c for c in columns if not re.match(r"^image_\d+", c)]

print("\nnon-image columns:", text_cols)
print(f"embedded image columns: {len(embedded_image_cols)}"
      f"{' e.g. ' + ', '.join(embedded_image_cols[:3]) if embedded_image_cols else ''}")

try:
    repo_files = HfApi().list_repo_files(cfg.hf_repo, repo_type="dataset")
    tops = sorted({f.split("/")[0] for f in repo_files})
    print(f"\nrepo has {len(repo_files)} files; top level: {tops}")
    print("sample image paths:", [f for f in repo_files if f.startswith("images/")][:3])
except Exception as exc:  # offline / gated / rate-limited -- not fatal
    repo_files = []
    print(f"\ncould not list repo files ({exc}); continuing")

# %%
print(json.dumps(
    {k: (str(v)[:300] + "..." if len(str(v)) > 300 else v)
     for k, v in raw[first_split][0].items()
     if not re.match(r"^image_\d+$", k)},
    indent=2, default=str,
)[:2500])

# %% [markdown]
# ## 5. Normalise rows into cases
#
# `options` may arrive as a dict, a struct, or a JSON string depending on how the split
# was materialised; `correct_answer` is a letter. Both are normalised to a list of
# option strings plus an integer label, so nothing downstream depends on the letter.

# %%
LETTERS = ["A", "B", "C", "D", "E"]
MAX_OPTION_CHARS = 300   # keeps truncation="only_first" from ever overflowing


def clip_option(v) -> str:
    return str(v).strip()[:MAX_OPTION_CHARS]


def parse_options(raw_opts):
    """-> (letters, texts). Accepts dict, JSON string, or list."""
    if raw_opts is None:
        return [], []
    if isinstance(raw_opts, str):
        try:
            raw_opts = json.loads(raw_opts)
        except json.JSONDecodeError:
            import ast
            raw_opts = ast.literal_eval(raw_opts)
    if isinstance(raw_opts, dict):
        # Struct columns can carry nulls for absent slots; drop them.
        pairs = [(k, v) for k, v in raw_opts.items() if v is not None and str(v).strip()]
        pairs.sort(key=lambda kv: kv[0])
        return [k for k, _ in pairs], [clip_option(v) for _, v in pairs]
    if isinstance(raw_opts, (list, tuple)):
        texts = [clip_option(v) for v in raw_opts if v is not None and str(v).strip()]
        return LETTERS[:len(texts)], texts
    raise TypeError(f"unhandled options type: {type(raw_opts)}")


def build_context(row) -> str:
    parts = []
    for fname in cfg.context_fields:
        val = row.get(fname)
        if val:
            parts.append(f"{fname.replace('_', ' ').title()}: {str(val).strip()}")
    return "\n".join(parts) if parts else "No clinical information provided."


def image_paths_for(row, limit: int) -> List[str]:
    out = []
    for i in range(1, 50):
        if len(out) >= limit:
            break
        p = row.get(f"image_{i:02d}_path")
        if p:
            out.append(str(p))
    return out


def normalise(row, idx: int) -> Optional[dict]:
    letters, texts = parse_options(row.get("options"))
    if len(texts) < 2:
        return None

    answer = row.get("correct_answer")
    label = None
    if answer is not None and str(answer).strip().upper() in letters:
        label = letters.index(str(answer).strip().upper())
    else:
        # Fall back to matching the answer text if the letter is missing or odd.
        target = str(row.get("correct_answer_text") or answer or "").strip().lower()
        for j, t in enumerate(texts):
            if t.lower() == target:
                label = j
                break
    if label is None:
        return None

    return {
        "case_id": str(row.get("title") or f"row{idx}"),
        "context": build_context(row),
        "options": texts,
        "label": label,
        "image_paths": image_paths_for(row, cfg.max_images),
        "row_index": idx,
        # kept for the breakdown at the end, not fed to the model
        "icd_chapter": row.get("ICD Chapter") or "unknown",
        "is_longitudinal": bool(row.get("is_longitudinal") or False),
        "image_count": int(row.get("image_count") or 0),
    }


def build_cases(split_name: str, limit: Optional[int]) -> List[dict]:
    ds = raw[split_name]
    # Selecting only the columns we need stops `datasets` decoding 49 embedded
    # image columns per row, which otherwise dominates this loop.
    keep = [c for c in ds.column_names if not IMAGE_COL_RE.match(c)]
    ds = ds.select_columns(keep)
    if limit is not None:
        ds = ds.select(range(min(limit, len(ds))))

    cases, dropped = [], 0
    for i, row in enumerate(tqdm(ds, desc=f"normalising {split_name}", total=len(ds))):
        c = normalise(row, i)
        if c is None:
            dropped += 1
        else:
            cases.append(c)
    print(f"{split_name}: {len(cases)} cases kept, {dropped} dropped (unparseable options/answer)")
    return cases


train_cases = build_cases(cfg.train_split, cfg.limit_train)
eval_cases = build_cases(cfg.eval_split, cfg.limit_eval)

n_opts = np.array([len(c["options"]) for c in train_cases])
labels = np.array([c["label"] for c in train_cases])
print(f"\noptions per case: min {n_opts.min()} max {n_opts.max()} mean {n_opts.mean():.2f}")
print(f"label distribution (train): {np.bincount(labels, minlength=5)}")
print(f"chance accuracy: {1.0 / n_opts.mean():.1%}")
print(f"\nexample context:\n{train_cases[0]['context'][:600]}")
print(f"\noptions: {train_cases[0]['options']}")
print(f"answer : {LETTERS[train_cases[0]['label']]}")

# %% [markdown]
# ## 6. Locate the image files
#
# The images are a separate folder in the dataset repo (`images/caseXXXXX/<id>.jpg`),
# referenced by the `image_NN_path` columns. Some releases also embed the images
# directly in the parquet; if that is what you have, they get written out once so that
# everything downstream is a plain file path.
#
# This is the big download: ~8k cases at ~6.6 images each, so budget several GB of disk
# and a fair wait the first time. It is cached by `huggingface_hub`, so it only happens
# once. Set `cfg.use_images = False` to skip it entirely and train the text-only
# baseline.

# %%
def resolve_image_root() -> Optional[Path]:
    """Return the directory that `image_NN_path` values are relative to."""
    try:
        snap = Path(snapshot_download(
            cfg.hf_repo, repo_type="dataset",
            allow_patterns=["images/**"],
        ))
    except Exception as exc:
        print(f"snapshot_download of images/ failed: {exc}")
        return None

    sample = next((p for c in train_cases + eval_cases for p in c["image_paths"]), None)
    if sample is None:
        return None
    # `image_NN_path` is usually repo-relative ("images/caseX/y.jpg"), but handle a
    # release that stores it relative to images/ instead.
    for root in (snap, snap / "images", snap.parent):
        if (root / sample).exists():
            print(f"image root: {root}")
            return root
    print(f"downloaded images/ to {snap} but '{sample}' is not under it")
    return None


def materialise_embedded_images(dest: Path) -> Optional[Path]:
    """Write parquet-embedded images to disk at their `image_NN_path` locations."""
    if not embedded_image_cols:
        return None
    dest.mkdir(parents=True, exist_ok=True)
    for split in (cfg.train_split, cfg.eval_split):
        if split not in raw:
            continue
        ds = raw[split]
        limit = cfg.limit_train if split == cfg.train_split else cfg.limit_eval
        if limit is not None:
            ds = ds.select(range(min(limit, len(ds))))
        for row in tqdm(ds, desc=f"extracting {split} images", total=len(ds)):
            for i in range(1, cfg.max_images + 1):
                img, rel = row.get(f"image_{i:02d}"), row.get(f"image_{i:02d}_path")
                if img is None or not rel:
                    continue
                out = dest / rel
                if out.exists():
                    continue
                out.parent.mkdir(parents=True, exist_ok=True)
                try:
                    img.convert("RGB").save(out, "JPEG", quality=92)
                except Exception:
                    continue
    return dest


IMAGE_ROOT = None
if cfg.use_images and cfg.image_source != "none":
    if cfg.image_source in ("auto", "files"):
        IMAGE_ROOT = resolve_image_root()
    if IMAGE_ROOT is None and cfg.image_source in ("auto", "embedded"):
        print("falling back to parquet-embedded images")
        IMAGE_ROOT = materialise_embedded_images(CACHE / "extracted_images")

if IMAGE_ROOT is None:
    if cfg.use_images:
        print("\n!! no images resolved -- training TEXT-ONLY.")
        print("   Check the repo file listing printed in section 4 and set")
        print("   cfg.image_source / IMAGE_ROOT by hand if the layout differs.")
    cfg.use_images = False
else:
    found = sum((IMAGE_ROOT / p).exists()
                for c in eval_cases[:50] for p in c["image_paths"])
    total = sum(len(c["image_paths"]) for c in eval_cases[:50])
    print(f"spot check: {found}/{total} of the first 50 eval cases' images exist on disk")

# %% [markdown]
# ## 7. Encode every image once and cache it
#
# The vision tower is frozen, so each image has exactly one embedding for the whole run.
# Computing them up front turns every training epoch into a text-only pass. The cache is
# keyed on the vision model name, so switching backbones recomputes rather than silently
# reusing the wrong vectors.

# %%
from PIL import Image
from transformers import AutoImageProcessor, AutoModel

Image.MAX_IMAGE_PIXELS = None
warnings.filterwarnings("ignore", message=".*Palette images with Transparency.*")


def load_vision_backbone(name: str):
    proc = AutoImageProcessor.from_pretrained(name)
    model = AutoModel.from_pretrained(name)
    # CLIP/SigLIP checkpoints carry a text tower too; we only want the vision side.
    if hasattr(model, "vision_model"):
        model = model.vision_model
    return proc, model


def pool_vision(out) -> torch.Tensor:
    pooled = getattr(out, "pooler_output", None)
    if pooled is not None:
        return pooled
    return out.last_hidden_state.mean(dim=1)


class ImageFolderDataset(Dataset):
    def __init__(self, rel_paths: List[str], root: Path, processor):
        self.rel_paths, self.root, self.processor = rel_paths, root, processor

    def __len__(self):
        return len(self.rel_paths)

    def __getitem__(self, i):
        try:
            with Image.open(self.root / self.rel_paths[i]) as im:
                px = self.processor(images=im.convert("RGB"), return_tensors="pt")["pixel_values"][0]
            return px, 1
        except Exception:
            # Missing or corrupt file: emit a zero image and mark it invalid.
            size = getattr(self.processor, "crop_size", None) or getattr(self.processor, "size", {})
            h = size.get("height") or size.get("shortest_edge") or 224
            return torch.zeros(3, h, h), 0


def compute_image_features():
    """-> (feats [N, D] float16, path_to_index dict). Every image encoded exactly once."""
    uniq = sorted({p for c in train_cases + eval_cases for p in c["image_paths"]})
    tag = re.sub(r"[^A-Za-z0-9]+", "_", cfg.vision_model)
    cache_npz = CACHE / f"imgfeat__{tag}__{len(uniq)}.npz"

    if cache_npz.exists():
        z = np.load(cache_npz, allow_pickle=True)
        cached_paths = list(z["paths"])
        print(f"loaded cached image features: {z['feats'].shape} from {cache_npz.name}")
        return z["feats"], {p: i for i, p in enumerate(cached_paths)}

    print(f"encoding {len(uniq)} unique images with {cfg.vision_model}")
    processor, vmodel = load_vision_backbone(cfg.vision_model)
    vmodel = vmodel.to(device).eval()
    for p in vmodel.parameters():
        p.requires_grad_(False)

    loader = DataLoader(
        ImageFolderDataset(uniq, IMAGE_ROOT, processor),
        batch_size=cfg.vision_batch_size, shuffle=False,
        num_workers=cfg.num_workers, pin_memory=(device.type == "cuda"),
    )

    chunks, n_bad = [], 0
    with torch.no_grad():
        for px, ok in tqdm(loader, desc="vision forward"):
            px = px.to(device, non_blocking=True)
            with torch.autocast(device.type, dtype=AMP_DTYPE, enabled=USE_AMP):
                feat = pool_vision(vmodel(pixel_values=px))
            feat = feat.float()
            # Zero out unreadable files so they contribute nothing.
            feat = feat * ok.to(device).unsqueeze(1).float()
            n_bad += int((ok == 0).sum())
            chunks.append(feat.cpu().numpy().astype(np.float16))

    feats = np.concatenate(chunks, axis=0)
    np.savez(cache_npz, feats=feats, paths=np.array(uniq, dtype=object))
    print(f"encoded {feats.shape} ({n_bad} unreadable) -> {cache_npz.name}")

    del vmodel
    if device.type == "cuda":
        torch.cuda.empty_cache()
    return feats, {p: i for i, p in enumerate(uniq)}


if cfg.use_images:
    IMG_FEATS, PATH_TO_IDX = compute_image_features()
    IMG_DIM = IMG_FEATS.shape[1]
else:
    IMG_FEATS, PATH_TO_IDX, IMG_DIM = None, {}, 0
print(f"image feature dim: {IMG_DIM}")

# %% [markdown]
# ## 8. Dataset and collator
#
# One case becomes five encoder sequences — `(context, option_k)` for k in A..E — and
# the loss is cross-entropy over the five scores. Scoring option *text* rather than a
# letter is what stops the model learning a position prior; `shuffle_options` removes
# any residue of one.

# %%
from transformers import AutoTokenizer

tokenizer = AutoTokenizer.from_pretrained(cfg.text_model)

# The visual prefix eats into the encoder's position budget, so reserve room for it.
N_VIS = cfg.max_images if cfg.use_images else 0
TEXT_MAX_LEN = cfg.max_length - N_VIS
assert TEXT_MAX_LEN > 32, "max_length too small for the requested number of images"


class MedThinkVQADataset(Dataset):
    def __init__(self, cases: List[dict], train: bool):
        self.cases, self.train = cases, train

    def __len__(self):
        return len(self.cases)

    def __getitem__(self, i):
        case = self.cases[i]
        options, label = list(case["options"]), case["label"]

        if self.train and cfg.shuffle_options:
            order = list(range(len(options)))
            random.shuffle(order)
            options = [options[j] for j in order]
            label = order.index(label)

        img_idx = [PATH_TO_IDX[p] for p in case["image_paths"] if p in PATH_TO_IDX]
        return {
            "context": case["context"],
            "options": options,
            "label": label,
            "img_idx": img_idx[:cfg.max_images],
            "case_id": case["case_id"],
        }


def collate(batch):
    n_opt = max(len(b["options"]) for b in batch)

    contexts, options, valid = [], [], []
    for b in batch:
        padded = b["options"] + [""] * (n_opt - len(b["options"]))
        for opt in padded:
            contexts.append(b["context"])
            options.append(opt if opt else tokenizer.unk_token or "n/a")
        valid.append([1] * len(b["options"]) + [0] * (n_opt - len(b["options"])))

    enc = tokenizer(
        contexts, options,
        truncation="only_first",       # keep the option intact, trim the history
        max_length=TEXT_MAX_LEN,
        padding=True,
        return_tensors="pt",
    )

    out = {
        "input_ids": enc["input_ids"].view(len(batch), n_opt, -1),
        "attention_mask": enc["attention_mask"].view(len(batch), n_opt, -1),
        "labels": torch.tensor([b["label"] for b in batch], dtype=torch.long),
        "option_mask": torch.tensor(valid, dtype=torch.bool),
        "case_ids": [b["case_id"] for b in batch],
    }
    if "token_type_ids" in enc:
        out["token_type_ids"] = enc["token_type_ids"].view(len(batch), n_opt, -1)

    if cfg.use_images:
        feats = torch.zeros(len(batch), cfg.max_images, IMG_DIM)
        mask = torch.zeros(len(batch), cfg.max_images, dtype=torch.bool)
        for i, b in enumerate(batch):
            if b["img_idx"]:
                feats[i, :len(b["img_idx"])] = torch.from_numpy(
                    IMG_FEATS[b["img_idx"]].astype(np.float32))
                mask[i, :len(b["img_idx"])] = True
        out["image_feats"], out["image_mask"] = feats, mask

    return out


train_ds = MedThinkVQADataset(train_cases, train=True)
eval_ds = MedThinkVQADataset(eval_cases, train=False)

train_loader = DataLoader(
    train_ds, batch_size=cfg.batch_size, shuffle=True, collate_fn=collate,
    num_workers=cfg.num_workers, pin_memory=(device.type == "cuda"), drop_last=True,
)
eval_loader = DataLoader(
    eval_ds, batch_size=cfg.batch_size * 2, shuffle=False, collate_fn=collate,
    num_workers=cfg.num_workers, pin_memory=(device.type == "cuda"),
)

_b = next(iter(train_loader))
print({k: (tuple(v.shape) if torch.is_tensor(v) else type(v).__name__) for k, v in _b.items()})
print("\ndecoded sequence 0:\n", tokenizer.decode(_b["input_ids"][0, 0], skip_special_tokens=False)[:700])

# %% [markdown]
# ## 9. The model
#
# Cached image vectors are projected to the text encoder's width and spliced in as
# `max_images` extra tokens directly after `[CLS]`, so self-attention mixes text and
# images from layer one. The encoder sees them as ordinary input embeddings — it adds
# its own position and segment embeddings on top — so nothing about the pretrained stack
# is special-cased. Padded image slots are masked out via the attention mask.

# %%
from transformers import AutoModel as AutoTextModel


class VisualPrefixMultipleChoice(nn.Module):
    def __init__(self, text_model_name: str, img_dim: int, n_vis: int, dropout: float):
        super().__init__()
        self.encoder = AutoTextModel.from_pretrained(text_model_name)
        hidden = self.encoder.config.hidden_size
        self.n_vis = n_vis
        self.use_images = n_vis > 0 and img_dim > 0

        if self.use_images:
            self.vis_proj = nn.Sequential(
                nn.Linear(img_dim, hidden), nn.GELU(), nn.Linear(hidden, hidden),
            )
            self.vis_ln = nn.LayerNorm(hidden)

        self.dropout = nn.Dropout(dropout)
        self.scorer = nn.Linear(hidden, 1)

    def _word_embeddings(self):
        """The token-embedding table, for BERT/RoBERTa/DeBERTa-style encoders."""
        emb = self.encoder.get_input_embeddings()
        if emb is None:
            raise RuntimeError(f"{type(self.encoder).__name__} exposes no input embeddings")
        return emb

    def forward(self, input_ids, attention_mask, token_type_ids=None,
                image_feats=None, image_mask=None, labels=None, option_mask=None):
        bsz, n_opt, seq = input_ids.shape
        flat_ids = input_ids.view(bsz * n_opt, seq)
        flat_mask = attention_mask.view(bsz * n_opt, seq)
        flat_tt = token_type_ids.view(bsz * n_opt, seq) if token_type_ids is not None else None

        if self.use_images and image_feats is not None:
            # (bsz, n_vis, img_dim) -> one hidden-width token per image, repeated
            # across the options so every option attends to the same images.
            vis = self.vis_ln(self.vis_proj(image_feats))
            vis = vis.unsqueeze(1).expand(-1, n_opt, -1, -1).reshape(bsz * n_opt, self.n_vis, -1)
            vmask = image_mask.unsqueeze(1).expand(-1, n_opt, -1).reshape(bsz * n_opt, self.n_vis)

            words = self._word_embeddings()(flat_ids)
            # Splice after [CLS] so the pooled position stays at index 0.
            embeds = torch.cat([words[:, :1], vis.to(words.dtype), words[:, 1:]], dim=1)
            flat_mask = torch.cat([flat_mask[:, :1], vmask.long(), flat_mask[:, 1:]], dim=1)
            if flat_tt is not None:
                pad = torch.zeros(bsz * n_opt, self.n_vis, dtype=flat_tt.dtype, device=flat_tt.device)
                flat_tt = torch.cat([flat_tt[:, :1], pad, flat_tt[:, 1:]], dim=1)

            kwargs = {"inputs_embeds": embeds, "attention_mask": flat_mask}
        else:
            kwargs = {"input_ids": flat_ids, "attention_mask": flat_mask}

        if flat_tt is not None:
            kwargs["token_type_ids"] = flat_tt

        out = self.encoder(**kwargs)
        pooled = out.last_hidden_state[:, 0]           # [CLS]
        logits = self.scorer(self.dropout(pooled)).view(bsz, n_opt)

        # Cases with fewer than n_opt options carry padding slots; make them unpickable.
        if option_mask is not None:
            logits = logits.masked_fill(~option_mask, torch.finfo(logits.dtype).min)

        loss = F.cross_entropy(logits, labels) if labels is not None else None
        return loss, logits


model = VisualPrefixMultipleChoice(
    cfg.text_model, IMG_DIM, N_VIS, cfg.dropout,
).to(device)

n_train = sum(p.numel() for p in model.parameters() if p.requires_grad)
print(f"trainable parameters: {n_train / 1e6:.1f}M")
if N_VIS:
    print(f"visual prefix       : {N_VIS} tokens of dim {model.encoder.config.hidden_size}")
else:
    print("visual prefix       : disabled (text-only)")

# %% [markdown]
# ## 10. Optimiser and training loop
#
# The pretrained encoder gets a small learning rate; the randomly-initialised projection
# and scorer get a larger one, since they start from noise and would otherwise barely
# move in four epochs.

# %%
from transformers import get_linear_schedule_with_warmup

NEW_MODULE_PREFIXES = ("vis_proj", "vis_ln", "scorer")


def build_optimizer(model):
    no_decay = ("bias", "LayerNorm.weight", "layer_norm.weight", "layernorm.weight")
    groups = {
        ("enc", "decay"): [], ("enc", "nodecay"): [],
        ("new", "decay"): [], ("new", "nodecay"): [],
    }
    for name, p in model.named_parameters():
        if not p.requires_grad:
            continue
        which = "new" if name.startswith(NEW_MODULE_PREFIXES) else "enc"
        decay = "nodecay" if any(nd in name for nd in no_decay) else "decay"
        groups[(which, decay)].append(p)

    spec = [
        {"params": groups[("enc", "decay")], "lr": cfg.lr_encoder, "weight_decay": cfg.weight_decay},
        {"params": groups[("enc", "nodecay")], "lr": cfg.lr_encoder, "weight_decay": 0.0},
        {"params": groups[("new", "decay")], "lr": cfg.lr_head, "weight_decay": cfg.weight_decay},
        {"params": groups[("new", "nodecay")], "lr": cfg.lr_head, "weight_decay": 0.0},
    ]
    return torch.optim.AdamW([g for g in spec if g["params"]])


optimizer = build_optimizer(model)
steps_per_epoch = max(1, len(train_loader) // cfg.grad_accum)
total_steps = steps_per_epoch * cfg.epochs
scheduler = get_linear_schedule_with_warmup(
    optimizer, int(total_steps * cfg.warmup_ratio), total_steps)

# A scaler is only needed for fp16; bf16 has the range to go without one.
need_scaler = USE_AMP and AMP_DTYPE == torch.float16
try:
    scaler = torch.amp.GradScaler("cuda", enabled=need_scaler)
except (AttributeError, TypeError):      # torch < 2.4
    scaler = torch.cuda.amp.GradScaler(enabled=need_scaler)

print(f"{len(train_loader)} batches/epoch, {total_steps} optimiser steps total")


def to_device(batch):
    return {k: (v.to(device, non_blocking=True) if torch.is_tensor(v) else v)
            for k, v in batch.items()}


@torch.no_grad()
def evaluate(loader):
    model.eval()
    preds, golds, losses = [], [], []
    for batch in tqdm(loader, desc="eval", leave=False):
        batch = to_device(batch)
        with torch.autocast(device.type, dtype=AMP_DTYPE, enabled=USE_AMP):
            loss, logits = model(
                input_ids=batch["input_ids"],
                attention_mask=batch["attention_mask"],
                token_type_ids=batch.get("token_type_ids"),
                image_feats=batch.get("image_feats"),
                image_mask=batch.get("image_mask"),
                labels=batch["labels"],
                option_mask=batch["option_mask"],
            )
        losses.append(loss.float().item())
        preds.extend(logits.float().argmax(-1).cpu().tolist())
        golds.extend(batch["labels"].cpu().tolist())

    acc = float(np.mean(np.array(preds) == np.array(golds)))
    return acc, float(np.mean(losses)), preds, golds


def train():
    best_acc, history = 0.0, []
    ckpt = CACHE / "best_model.pt"

    for epoch in range(1, cfg.epochs + 1):
        model.train()
        running, seen = 0.0, 0
        optimizer.zero_grad(set_to_none=True)
        bar = tqdm(train_loader, desc=f"epoch {epoch}/{cfg.epochs}")

        for step, batch in enumerate(bar, start=1):
            batch = to_device(batch)
            with torch.autocast(device.type, dtype=AMP_DTYPE, enabled=USE_AMP):
                loss, _ = model(
                    input_ids=batch["input_ids"],
                    attention_mask=batch["attention_mask"],
                    token_type_ids=batch.get("token_type_ids"),
                    image_feats=batch.get("image_feats"),
                    image_mask=batch.get("image_mask"),
                    labels=batch["labels"],
                    option_mask=batch["option_mask"],
                )
            scaler.scale(loss / cfg.grad_accum).backward()

            if step % cfg.grad_accum == 0 or step == len(train_loader):
                scaler.unscale_(optimizer)
                torch.nn.utils.clip_grad_norm_(model.parameters(), cfg.max_grad_norm)
                scaler.step(optimizer)
                scaler.update()
                optimizer.zero_grad(set_to_none=True)
                # Guard the tail step, which can exceed the scheduler's planned length.
                if scheduler.last_epoch < total_steps:
                    scheduler.step()

            running += loss.float().item()
            seen += 1
            bar.set_postfix(loss=f"{running / seen:.4f}", lr=f"{scheduler.get_last_lr()[0]:.2e}")

        record = {"epoch": epoch, "train_loss": running / max(seen, 1)}
        if cfg.eval_every_epoch or epoch == cfg.epochs:
            acc, eval_loss, _, _ = evaluate(eval_loader)
            record.update(eval_acc=acc, eval_loss=eval_loss)
            print(f"epoch {epoch}: train_loss {record['train_loss']:.4f} | "
                  f"eval_loss {eval_loss:.4f} | eval_acc {acc:.2%}")
            if acc > best_acc:
                best_acc = acc
                torch.save({"model": model.state_dict(), "epoch": epoch, "acc": acc}, ckpt)
                print(f"  new best -> {ckpt}")
        else:
            print(f"epoch {epoch}: train_loss {record['train_loss']:.4f}")
        history.append(record)

    if ckpt.exists():
        model.load_state_dict(torch.load(ckpt, map_location=device)["model"])
        print(f"\nreloaded best checkpoint ({best_acc:.2%})")
    return history, best_acc


history, best_acc = train()

# %% [markdown]
# ## 11. Results
#
# Chance is 20%. The interesting comparison is not against chance but against the same
# run with `cfg.use_images = False` — that difference is what the images are worth to
# this model.

# %%
acc, eval_loss, preds, golds = evaluate(eval_loader)
preds_arr, golds_arr = np.array(preds), np.array(golds)
correct = preds_arr == golds_arr
n = len(golds_arr)
# Normal-approximation interval; with n=720 it is roughly +/- 3.5 points.
se = float(np.sqrt(acc * (1 - acc) / n)) if n else 0.0

print(f"test accuracy : {acc:.2%}  (+/- {1.96 * se:.2%}, 95% CI, n={n})")
print(f"test loss     : {eval_loss:.4f}")
print(f"chance        : {1 / np.mean([len(c['options']) for c in eval_cases]):.2%}")
print(f"images used   : {cfg.use_images}  |  context fields: {cfg.context_fields}")


def breakdown(title, keyfn, min_n=15):
    buckets = {}
    for case, ok in zip(eval_cases, correct):
        buckets.setdefault(keyfn(case), []).append(ok)
    rows = [(k, float(np.mean(v)), len(v)) for k, v in buckets.items() if len(v) >= min_n]
    if not rows:
        return
    print(f"\n{title}")
    for k, a, cnt in sorted(rows, key=lambda r: -r[1]):
        label = str(k)[:58]
        print(f"  {label:<60} {a:>6.1%}  (n={cnt})")


breakdown("by ICD chapter", lambda c: c["icd_chapter"])
breakdown("by longitudinal", lambda c: "longitudinal" if c["is_longitudinal"] else "single timepoint")
breakdown("by image count", lambda c: f"{min(c['image_count'], 10)}+ images"
          if c["image_count"] >= 10 else f"{c['image_count']} images")

# Where a position prior would show up: a healthy run stays near uniform.
print(f"\npredicted option distribution: {np.bincount(preds_arr, minlength=5)}")
print(f"gold option distribution     : {np.bincount(golds_arr, minlength=5)}")

# %% [markdown]
# ## 12. Save predictions and the run config

# %%
run = {
    "config": {k: (str(v) if isinstance(v, Path) else v) for k, v in vars(cfg).items()},
    "accuracy": acc,
    "eval_loss": eval_loss,
    "n_eval": n,
    "history": history,
    "predictions": [
        {"case_id": c["case_id"], "pred": LETTERS[p], "gold": LETTERS[g], "correct": bool(p == g)}
        for c, p, g in zip(eval_cases, preds, golds)
    ],
}
out_path = CACHE / "run_results.json"
out_path.write_text(json.dumps(run, indent=2, default=str))
print(f"wrote {out_path}  ({acc:.2%} on {n} cases)")
print(f"best checkpoint: {CACHE / 'best_model.pt'}")

# %% [markdown]
# ## What to try next
#
# In rough order of expected return:
#
# 1. **Run it twice, `use_images` on and off.** That one number — the gap — is the only
#    thing here that says whether the images are doing any work. Everything else is a
#    leaderboard figure.
# 2. **Unfreeze the vision tower's last few blocks.** Cached features are frozen
#    ImageNet/WebLI-scale representations; radiology is far from that distribution. This
#    costs the caching trick, so expect epochs to get much slower.
# 3. **Swap in a domain vision encoder** — `microsoft/rad-dino` (chest imaging) or
#    BiomedCLIP. Change `cfg.vision_model`; the cache key includes the model name, so
#    features recompute automatically.
# 4. **Attention-pool the images instead of a flat prefix**, conditioned on the option
#    being scored, so different options can look at different images.
# 5. **Go generative.** A ~7B VLM (Qwen2.5-VL, InternVL) with LoRA over the same five
#    options is the approach the benchmark is really built for. Much heavier than this;
#    this notebook is the baseline you would want to beat first.
#
# One caveat worth keeping in view: a discriminative scorer over five fixed options is a
# weaker task than the benchmark's own protocol, which asks for per-image findings, an
# integrated summary, and a reasoned differential. Accuracy here is **not** comparable to
# the leaderboard.
