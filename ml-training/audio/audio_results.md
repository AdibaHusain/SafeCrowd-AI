# Audio branch: result

Model: `MIT/ast-finetuned-audioset-10-10-0.4593` (AudioSet, not retrained). Risk weights from `app/audio.py`, not fitted to this data.

| Set | Danger clips | Safe clips |
|---|---|---|
| Tune | 80 | 160 |
| Test | 80 | 160 |

**Threshold chosen on the tune clips:** `0.015` (most danger caught with at most 5% false alarms).

| Set | AUC | Danger caught | False alarms | Precision | Recall |
|---|---|---|---|---|---|
| Tune | 0.969 | 69/80 | 7/160 | 0.91 | 0.86 |
| Test | 0.969 | 62/80 | 6/160 | 0.91 | 0.78 |

## Test confusion matrix

| | Predicted danger | Predicted safe |
|---|---|---|
| Actually danger | 62 | 18 |
| Actually safe | 6 | 154 |

## Mistakes on the test clips

Missed danger (18):
- esc50_crying_baby_1-211527-B-20.wav: risk 0.01, model heard Baby cry, infant cry
- esc50_glass_breaking_1-20133-A-39.wav: risk 0.01, model heard Breaking
- esc50_glass_breaking_1-84536-A-39.wav: risk 0.00, model heard Breaking
- esc50_glass_breaking_1-85168-A-39.wav: risk 0.01, model heard Breaking
- esc50_glass_breaking_1-85184-A-39.wav: risk 0.00, model heard Breaking
- esc50_glass_breaking_1-977-A-39.wav: risk 0.00, model heard Chink, clink
- esc50_glass_breaking_2-112213-A-39.wav: risk 0.00, model heard Breaking
- esc50_glass_breaking_2-112213-B-39.wav: risk 0.01, model heard Breaking
- esc50_glass_breaking_2-141563-A-39.wav: risk 0.01, model heard Breaking
- esc50_glass_breaking_2-250710-A-39.wav: risk 0.00, model heard Coin (dropping)
- esc50_glass_breaking_3-203375-A-39.wav: risk 0.00, model heard Breaking
- esc50_glass_breaking_3-216281-A-39.wav: risk 0.01, model heard Breaking
- esc50_glass_breaking_3-216284-A-39.wav: risk 0.01, model heard Chink, clink
- esc50_glass_breaking_4-204777-B-39.wav: risk 0.00, model heard Glass
- esc50_glass_breaking_4-204777-C-39.wav: risk 0.00, model heard Breaking

False alarms (6):
- esc50_airplane_2-78781-A-47.wav: risk 0.03, model heard Vehicle
- esc50_cat_4-133047-B-5.wav: risk 0.02, model heard Domestic animals, pets
- esc50_dog_3-180256-A-0.wav: risk 0.02, model heard Animal
- esc50_laughing_4-181599-A-26.wav: risk 0.02, model heard Speech
- esc50_rain_3-157487-A-10.wav: risk 0.02, model heard Rain on surface
- esc50_wind_2-104952-A-16.wav: risk 0.02, model heard Thunder

## Use this

`AUDIO_FUSION_AT=0.015`  (set it before starting the ML service; keep `AUDIO_FUSION=false` until you are happy)

## Limitations and notes

* AST (MIT/ast-finetuned-audioset-10-10-0.4593) used as-is from AudioSet, not retrained. Only the decision threshold was chosen on a tune set and measured once on a separate test set. RISK_WEIGHTS were not changed.
* Data: ESC-50 (CC-BY-NC, evaluation only) + extra clips from Freesound/Wikimedia (CC0/CC-BY) and SESA (CC-BY-4.0). Full list in clips_sources.csv.
* Only about 52 extra clips (scream, gunshot, explosion, crowd noise, speech), so the false-alarm rate on crowd/speech rests on a small sample.
* Clips from the same source recording may appear in both tune and test sets.
* Most missed danger clips were ESC-50 glass_breaking: the model heard "Breaking / Chink, clink / Glass", which have no entry in RISK_WEIGHTS.
* Threshold 0.015 is low because risk scores are small. Behaviour in a real noisy environment is untested.
* Manual listening status: not manually verified.
* The earlier baseline run (ESC-50 only) was a pipeline check, not part of these results.

