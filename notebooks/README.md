# MedThinkVQA fine-tuning notebook

`medthinkvqa_finetune.ipynb` fine-tunes a small pretrained stack on
[MedThinkVQA](https://github.com/benluwang/MedThinkVQA) — an expert-annotated
benchmark of multi-image radiology cases — and reports test accuracy.

> **Unrelated to the BreastCare AI app.** This lives here because it was asked for
> here; it shares no code with `src/` and nothing in the app imports it.

## The task

Each case gives a clinical history, several radiology images, and five candidate
diagnoses. Pick the right one. 7,347 train / 720 test cases, so **chance is 20%**.

## The model

| Part | Default | Trained? |
| --- | --- | --- |
| Image encoder | `google/siglip-base-patch16-224` | frozen, features cached once |
| Text encoder | BiomedBERT base | fine-tuned |
| Fusion | cached image vectors projected in as a visual prefix after `[CLS]` | trained |
| Head | linear scorer over `[CLS]`, softmax across the five options | trained |

Each option is scored **by its text** and cross-entropy is taken across the five
scores, so the model cannot learn "the answer is usually C". Freezing the vision tower
and caching its output is what keeps this quick — images are encoded once, then every
epoch is a text-encoder-only pass.

## Running it

```bash
pip install -r requirements.txt
jupyter lab   # open medthinkvqa_finetune.ipynb, Run All
```

Set `SMOKE_TEST = True` in the config cell for a two-minute end-to-end check on a
subset before committing to a real run. Everything else you are likely to change —
backbones, epochs, batch size, how many images per case — is in that same cell.

On a single modern GPU: one-off ~15-30 min to download and embed the images, then a
few minutes per epoch.

## Two things to know before you read the accuracy

**Leakage.** Several dataset fields give the answer away. `IMAGING_FINDINGS` is a
radiologist's written reading of the images, `discussion` is the worked solution, and
`image_NN_caption` describes each image in diagnostic terms. `cfg.context_fields`
defaults to `CLINICAL_HISTORY` only. Adding `IMAGING_FINDINGS` measures an
*oracle-findings* upper bound, not a vision result; never add the other two.

**This is not a leaderboard number.** A discriminative scorer over five fixed options
is a much weaker task than the benchmark's own protocol, which asks for per-image
findings, an integrated summary, and a reasoned differential. The comparison worth
making is this notebook against itself with `cfg.use_images = False` — that gap is what
the images are worth to this model.

## Licence

The data is Eurorad-derived, CC BY-NC-SA 4.0, **research and education only**. Not a
clinical device; not for diagnosis, treatment, or triage.

## Files

| File | |
| --- | --- |
| `medthinkvqa_finetune.ipynb` | the notebook — this is what you run |
| `medthinkvqa_finetune.py` | same code in jupytext percent format; **source of truth**, since `.ipynb` JSON does not diff usefully |
| `build_notebook.py` | regenerates the `.ipynb` from the `.py` |
| `test_notebook.py` | offline test harness (see below) |

After editing the `.py`:

```bash
python build_notebook.py medthinkvqa_finetune.py medthinkvqa_finetune.ipynb
```

## Tests

`test_notebook.py` execs the notebook's real cells against a synthetic stand-in for the
dataset and tiny locally-built backbones, so it runs offline on CPU in about a minute
and needs no GPU, no model downloads, and no dataset:

```bash
python test_notebook.py
```

It covers option parsing (dict / JSON string / python-repr / list / nulls / clipping),
that labels survive option shuffling, that unreadable image files encode to zeros and
the feature cache round-trips, that the visual prefix lengthens the sequence with the
attention mask and `token_type_ids` kept in step, that padded image and option slots
stay inert while unmasked images do move the logits, that gradients reach the encoder,
projection and scorer, and the full train/eval/save path — in multimodal, text-only,
and no-`token_type_ids` (RoBERTa-style) configurations.
