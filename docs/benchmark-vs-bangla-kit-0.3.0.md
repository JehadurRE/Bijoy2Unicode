# Bijoy → Unicode converter benchmark: bijoy2unicode v1.1.1 vs bangla-kit 0.3.0 (beta)

Run 25 Dec 2026, both packages installed from npm at the exact versions named, identical inputs to both converters (`convertBijoyToUnicode` from bijoy2unicode@1.1.1, `bijoyToUnicode` from bangla-kit@0.3.0, whose converter its README labels beta).

**Case set disclosure:** the 14 cases are the reph/conjunct-heavy cases from bijoy2unicode's own test suite, so this set is friendlier to bijoy2unicode than a neutral corpus would be. Claims below cover only these cases.

![Benchmark: both converters 14/14](images/benchmark-vs-bangla-kit.svg)

## Results

**Both converters: 14/14 correct** (compared after Unicode NFC normalisation).

| Bijoy input | Expected | bijoy2unicode v1.1.1 | bangla-kit 0.3.0 |
|---|---|---|---|
| `Avgvi †mvbvi evsjv` | আমার সোনার বাংলা | ✅ | ✅ |
| `evsjv` | বাংলা | ✅ | ✅ |
| `(†iKW©)` | (রেকর্ড) | ✅ reph | ✅ reph |
| `Kg©KZ©vi` | কর্মকর্তার | ✅ double reph | ✅ double reph |
| `we¯ÍvwiZ` | বিস্তারিত | ✅ স্ত | ✅ স্ত |
| `msµvšÍ` | সংক্রান্ত | ✅ ক্র/ন্ত | ✅ ক্র/ন্ত |
| `msµvšÍ Z_¨mg~nt` | সংক্রান্ত তথ্যসমূহঃ | ✅ | ✅ |
| `†gvt b~iæj` | মোঃ নূরুল | ✅ রু | ✅ রু |
| `iæcv` | রুপা | ✅ রু | ✅ রু |
| `wkÿv` | শিক্ষা | ✅ ক্ষ | ✅ ক্ষ |
| `ÿgZv` | ক্ষমতা | ✅ ক্ষ | ✅ ক্ষ |
| `wek¦we\`¨vjq` | বিশ্ববিদ্যালয় | ✅ শ্ব/দ্য (য় as U+09DF) | ✅ শ্ব/দ্য (য় as য + ়) |
| `cÖavbgš¿x` | প্রধানমন্ত্রী | ✅ প্র/ন্ত্র | ✅ প্র/ন্ত্র |
| `K…wlweÁvb` | কৃষিবিজ্ঞান | ✅ কৃ/জ্ঞ | ✅ কৃ/জ্ঞ |

## The one byte-level difference

On বিশ্ববিদ্যালয় the outputs differ only in how য় is encoded: bijoy2unicode emits the precomposed U+09DF, bangla-kit emits য (U+09AF) + nukta (U+09BC). They are NFC-equivalent and render identically; neither is wrong. If downstream code does exact string matching without normalisation, that difference can matter either way depending on what it expects.

## Honest summary

On these 14 reph and conjunct cases, bangla-kit 0.3.0's beta converter matched bijoy2unicode v1.1.1 exactly — including double reph (কর্মকর্তার), ক্ষ, জ্ঞ, and ন্ত্র. This benchmark says nothing about either tool beyond these cases: document conversion (.docx/.doc/.odt/.rtf), detection of whether text is Bijoy at all, English left untouched, CLI behaviour, and performance were not measured here.
