// Research projects, one entry per line of work (several papers can share one project).
// Shown in the Projects section: one timeline row per project, details below on click.
// Dates use YYYY-MM or YYYY-MM-DD. Milestone kinds:
//   start      first public trace of the work
//   submitted  paper or abstract submitted (official deadline unless stated)
//   accepted   acceptance (official notification date unless stated)
//   preprint   preprint posted
//   release    code, model, data or formalization made public
//   presented  talk, poster or publication
//   scheduled  official future date
// Only public milestones belong here. All text is plain text.

window.PROFILE_PROJECTS_START = "2025-09";
window.PROFILE_PROJECTS = [
  {
    area: "Mathematics",
    title: "Recovering the minimum value from data",
    summary: "How precisely can the global minimum value of an unknown function be estimated from discrete data? This MA-498 senior research line studies error bounds for estimating global minimum values from fits to data, with formal proofs in Lean.",
    people: "With Pavel B. Dubovski (Stevens Institute of Technology).",
    peopleLinks: [{ text: "Pavel B. Dubovski", url: "https://www.stevens.edu/profile/pdubovsk" }],
    milestones: [
      { date: "2026-09", kind: "start", text: "MA-498 senior research with Pavel B. Dubovski begins" },
      { date: "2026-10-12", kind: "submitted", text: "Predicting Convex-Fitting Loss Near Critical Multiobjective Preferences submitted to EMO 2027" },
      { date: "2026-11-30", kind: "accepted", text: "EMO 2027 paper #118 accepted for an oral presentation" },
      { date: "2026-12-01", kind: "release", text: "Lean formalization of the EMO paper released", url: "https://github.com/Henry-Hanyue-Shen/predict_convex_fit_loss" },
      { date: "2026-12-22", kind: "release", text: "Localized double screening: data and programs released", url: "https://github.com/Henry-Hanyue-Shen/localized-double-screening" },
      { date: "2027-04-05", kind: "scheduled", text: "Oral presentation at EMO 2027, Exeter, UK (April 5–8)" }
    ]
  },
  {
    area: "Mathematics",
    title: "Volume products of cube-apex bodies",
    summary: "The exact attained minimum of the volume product over cube-apex bodies in every dimension, with a complete Lean 4 proof.",
    people: "With Pavel B. Dubovski.",
    peopleLinks: [{ text: "Pavel B. Dubovski", url: "https://www.stevens.edu/profile/pdubovsk" }],
    milestones: [
      { date: "2026-09-14", kind: "release", text: "Paper and Lean 4 proofs published on GitHub", url: "https://github.com/Henry-Hanyue-Shen/A-sharp-minimum-for-cube-apex-bodies-in-every-dimension" },
      { date: "2026-10-07", kind: "preprint", text: "A sharp minimum for cube-apex bodies in every dimension, arXiv:2610.11014 [math.MG]", url: "https://arxiv.org/abs/2610.11014" }
    ]
  },
  {
    area: "Mathematics",
    title: "Symmetry in exp–log computation graphs",
    summary: "Pareto-preserving symmetry normalization for evolutionary search over exp–log (EML) computation graphs, tested with NSGA-II and MOEA/D and backed by a Lean formalization.",
    people: "With Xinling Liao.",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-10", kind: "start", text: "Redraft and Lean formalization" },
      { date: "2026-12-13", kind: "release", text: "Code, experiments and Lean proofs released (MIT)", url: "https://github.com/Henry-Hanyue-Shen/eml_symmetry_normalization" }
    ]
  },
  {
    area: "Mathematics",
    title: "Self-locking frames",
    summary: "The minimum number of keys that lock an orthogonal laser-cut panel frame, proved and formalized in Lean, with a design program that places the keys.",
    people: "With Yi'ou Yu (Bartlett School of Architecture, University College London).",
    milestones: [
      { date: "2026-11-15", kind: "start", text: "Question posed: how few keys lock a laser-cut frame?" },
      { date: "2026-12-22", kind: "release", text: "Lean proofs, design program and Zenodo release v1.0.0", url: "https://github.com/Henry-Hanyue-Shen/self-locking-frames" }
    ]
  },
  {
    area: "Mathematics",
    title: "Neural collapse in Lean",
    summary: "A Lean 4 formalization of global-optimality results for neural collapse, with corrections to the published statements.",
    milestones: [
      { date: "2026-12-09", kind: "release", text: "Part I formalization and paper released", url: "https://github.com/Henry-Hanyue-Shen/neural_collapse_optimality" }
    ]
  },

  {
    area: "Artificial intelligence",
    title: "RISA for recaptured-image detection",
    summary: "Content-grouped multi-readout RISA, a closed-form readout on frozen transformer features with edge and texture cues, detects photographs of screens.",
    people: "With Xinling Liao.",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-08-30", kind: "release", text: "Detection model released on Hugging Face", url: "https://huggingface.co/HanyueShen/risa-recaptured-image-detection" },
      { date: "2026-09-29", kind: "submitted", text: "Content-Grouped Multi-Readout RISA for Recaptured-Image Detection submitted to VISAPP 2027" },
      { date: "2026-11-13", kind: "accepted", text: "VISAPP 2027 paper #22 accepted, recommended 20-minute oral" },
      { date: "2027-02-26", kind: "scheduled", text: "Presentation at VISAPP 2027, Valletta, Malta (February 26–28)" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Closed-form readouts of frozen networks",
    summary: "Standardized ridge readouts over several layers of a frozen backbone recover class information that the final layer leaves unused, with stability guarantees across the ridge penalty and for detector outputs kept by non-maximum suppression.",
    people: "With Xinling Liao (co-first authors).",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-08-24", kind: "start", text: "Multi-head readout protocol" },
      { date: "2026-09-23", kind: "submitted", text: "Two papers submitted to IEEE ICASSP 2027: Endpoint Stability of Standardized Ridge Readouts; Certifying Retained Detector Outputs under Shared Context" },
      { date: "2026-12-01", kind: "submitted", text: "Before Scaling, Extract: Closed-Form Readouts Recover Unused Class Information from Frozen Vision Networks submitted to NICE 2027" },
      { date: "2027-01-13", kind: "scheduled", text: "ICASSP 2027 notification" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Vote-count regression for MHIST",
    summary: "A DeiT-S/16 trained to predict how many of seven pathologists chose each class, with a rotation-consistency term, for colorectal polyp classification on MHIST.",
    people: "With Xinling Liao (equal contribution).",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-08", kind: "start", text: "Model and evidence package" },
      { date: "2026-10-29", kind: "submitted", text: "Submitted to VISAPP 2027 (second stage)" },
      { date: "2026-12-04", kind: "accepted", text: "VISAPP 2027 paper #297 accepted, poster presentation" },
      { date: "2026-12-18", kind: "release", text: "Training and evaluation code released", url: "https://github.com/Henry-Hanyue-Shen/mhist-vote-count" },
      { date: "2027-02-26", kind: "scheduled", text: "Poster at VISAPP 2027, Valletta, Malta" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Inference under a fixed GPU budget",
    summary: "Runs a 22B joint audio–video generator inside a fixed GPU working set by streaming subtensors, without lowering numerical precision.",
    people: "With Xinling Liao.",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-08-24", kind: "start", text: "Low-VRAM deployment work begins" },
      { date: "2026-10-01", kind: "submitted", text: "Submitted to the CONSTRAINT 2026 workshop at IEEE BigData" },
      { date: "2026-11-04", kind: "accepted", text: "CONSTRAINT 2026 paper accepted" },
      { date: "2026-12-14", kind: "presented", text: "Presented online at CONSTRAINT 2026 (paper S47201)", url: "https://lc4workshop.github.io/program_constraint.html#S47201" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Latent reaction–diffusion training",
    summary: "Training a compact CNN through a noisy Allen–Cahn latent flow toward fixed prototypes, used only during training, keeps its decisions stable under low-bit quantization.",
    people: "With Youya Wang, Pavel B. Dubovski and Mahmoud Ayyad (Stevens Institute of Technology).",
    peopleLinks: [{ text: "Pavel B. Dubovski", url: "https://www.stevens.edu/profile/pdubovsk" }],
    milestones: [
      { date: "2026-11-06", kind: "start", text: "Grid study on sea-state encoders" },
      { date: "2026-12-01", kind: "submitted", text: "A Training-Only Latent Reaction–Diffusion Flow Improves Low-Bit Quantization on Compact CNNs submitted to NICE 2027" },
      { date: "2026-12-17", kind: "release", text: "Decision-margin code and data released", url: "https://github.com/Henry-Hanyue-Shen/latent_pde_decision_margins" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Autoformalization for ambiguous inputs",
    summary: "Do autoformalization workflows recover every reading of an ambiguous request? Measured on text-to-SQL and logical forms by precision, coverage and cost.",
    people: "With Xinling Liao, Adarsh Vatsa and William Eiers (Neurosymbolic Software Engineering Laboratory, Stevens Institute of Technology).",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-09", kind: "start", text: "Research assistantship in the Neurosymbolic Software Engineering Laboratory begins" },
      { date: "2026-10-30", kind: "preprint", text: "Autoformalization for Ambiguous Inputs: Precision, Coverage, and Cost across SQL and Logical Forms, arXiv:2611.00340 [cs.SE]", url: "https://arxiv.org/abs/2611.00340" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Turning agent experience into programs",
    summary: "An agent practises on an operations task, writes its policy once as a program, and the program then runs with no model in the loop. Developed from the Avalon supply-chain agent; the preprint studies long-horizon vending operations, and inventory results are submitted to a public leaderboard.",
    people: "With Xinling Liao.",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-08", kind: "start", text: "Avalon supply-chain agent at YH Intelligence" },
      { date: "2026-09-06", kind: "release", text: "RISA–Avalon evaluation results released", url: "https://huggingface.co/datasets/HanyueShen/YunXiaoHe-RISA-Avalon-Eval" },
      { date: "2026-11-28", kind: "submitted", text: "Write-once program results submitted to the InventoryBench leaderboard (pull request)", url: "https://github.com/TianyiPeng/InventoryBench/pull/3" },
      { date: "2026-12-06", kind: "preprint", text: "Turning Agent Experience into Programs for Long-Term Vending Operations, arXiv:2612.10154 [cs.SE]", url: "https://arxiv.org/abs/2612.10154" }
    ]
  },
  {
    area: "Artificial intelligence",
    title: "Evaluating LLM trading agents",
    summary: "Backtests of large language model trading agents over nine assets in three markets show that returns-only inputs limit what the model can recall and that written rules generalize better than daily decisions.",
    people: "With Tianze Guan, Youya Wang and William Eiers (Stevens Institute of Technology).",
    milestones: [
      { date: "2026-11-16", kind: "start", text: "First backtests" },
      { date: "2026-12-10", kind: "preprint", text: "Writing Rules and Returns-Only Inputs for Better Evaluation of LLM Trading Agents in Financial Backtests across Three Markets, arXiv:2612.17914 [cs.CE]", url: "https://arxiv.org/abs/2612.17914" }
    ]
  },

  {
    area: "Engineering",
    title: "Camera-based sea-state classification",
    summary: "Recognizing sea state from camera images: compact fixed-prototype encoders with an INT8 readout, spatial voting over image regions, and the role of the surf zone in what coastal-camera classifiers see.",
    people: "With Xinling Liao, and with Raju Datla, Mahmoud Ayyad, Yonghui Shi and Tianze Guan (Stevens Institute of Technology).",
    peopleLinks: [{ text: "Raju Datla", url: "https://www.stevens.edu/profile/rdatla" }],
    milestones: [
      { date: "2026-01", kind: "start", text: "Sea-state recognition work begins" },
      { date: "2026-08-30", kind: "release", text: "TinySeaState-LatentINT8 encoder released on Hugging Face", url: "https://huggingface.co/HanyueShen/tiny-seastate-latent-int8" },
      { date: "2026-10-01", kind: "submitted", text: "Abstract for Fixed-Prototype Spatial Voting for Visual Sea-State Classification submitted to IMDC 2027" },
      { date: "2026-10-06", kind: "accepted", text: "IMDC 2027 abstract accepted; invited to submit the full paper" },
      { date: "2026-11-06", kind: "preprint", text: "Fixed-Prototype Spatial Voting for Visual Sea-State Classification, ESS Open Archive", url: "https://doi.org/10.22541/essoar.15011818/v1" },
      { date: "2026-11-24", kind: "submitted", text: "Abstract for White Sea, Calm Sea? How the Surf Zone Contributes to Camera-Based Sea State Classification submitted to OMAE 2027" },
      { date: "2026-12-01", kind: "accepted", text: "OMAE 2027 abstract accepted" },
      { date: "2027-01-14", kind: "scheduled", text: "OMAE 2027 draft paper due" },
      { date: "2027-02-11", kind: "scheduled", text: "OMAE 2027 paper notification" }
    ]
  },
  {
    area: "Engineering",
    title: "Supercavitating vehicles",
    summary: "The Critical Maneuverability Theorem, a first-principles design framework for agile supercavitating vehicles.",
    milestones: [
      { date: "2026-01-12", kind: "submitted", text: "Submitted to IEEE OCEANS 2026 Sanya" },
      { date: "2026-02-22", kind: "accepted", text: "Accepted to IEEE OCEANS 2026 Sanya" },
      { date: "2026-05-27", kind: "presented", text: "The Critical Maneuverability Theorem presented in Sanya and published in the IEEE OCEANS 2026 proceedings (DOI 10.1109/OCEANS66983.2026.11617166)", url: "https://ieeexplore.ieee.org/document/11617166/" }
    ]
  },
  {
    area: "Engineering",
    title: "A bio-inspired wing for air and water",
    summary: "A puffin-inspired supercritical airfoil for vehicles that fly and swim, designed with a Kármán–Trefftz parameterization and checked with XFOIL, Fluent and experiment.",
    milestones: [
      { date: "2025-12-01", kind: "submitted", text: "FEDSM 2026 abstract submitted" },
      { date: "2025-12-15", kind: "accepted", text: "FEDSM 2026 abstract accepted" },
      { date: "2026-01-26", kind: "submitted", text: "Full paper submitted" },
      { date: "2026-03-09", kind: "accepted", text: "FEDSM2026-184505 accepted (Technical Paper Publication)" },
      { date: "2026-07-29", kind: "presented", text: "One Wing for Two Worlds presented in Bellevue, WA", url: "https://github.com/Henry-Hanyue-Shen/Works_And_Presentations/blob/main/FEDSM26/FEDSM-26_184505_PPT.pdf" }
    ]
  },
  {
    area: "Engineering",
    title: "Airfoil coefficients from sparse data",
    summary: "Residual manifolds over a physics baseline, with cloud-based uncertainty, for predicting aerodynamic coefficients of airfoils from sparse data.",
    milestones: [
      { date: "2025-12-01", kind: "submitted", text: "FEDSM 2026 abstract submitted" },
      { date: "2025-12-15", kind: "accepted", text: "FEDSM 2026 abstract accepted" },
      { date: "2026-01-26", kind: "submitted", text: "Full paper submitted" },
      { date: "2026-04-06", kind: "accepted", text: "FEDSM2026-184498 accepted (Technical Paper Publication)" },
      { date: "2026-07-27", kind: "presented", text: "Residual Manifolds and Cloud Uncertainty presented in Bellevue, WA", url: "https://github.com/Henry-Hanyue-Shen/Works_And_Presentations/blob/main/FEDSM26/FEDSM-26_184498_PPT.pdf" }
    ]
  },
  {
    area: "Engineering",
    title: "Learning unsteady flows",
    summary: "Two papers on machine learning for unsteady fluid dynamics: complex spectral binding networks for atmospheric gravity waves, and a speed-gradient operator that recovers asymptotic static states in viscous flows.",
    milestones: [
      { date: "2026-03-25", kind: "accepted", text: "Both IMECE 2026 abstracts accepted" },
      { date: "2026-05-05", kind: "submitted", text: "Draft papers submitted" },
      { date: "2026-06-23", kind: "accepted", text: "IMECE2026-192090 and 192091 accepted (Technical Paper Publication)" },
      { date: "2026-11-11", kind: "presented", text: "Both papers presented in Vancouver", url: "https://github.com/Henry-Hanyue-Shen/Works_And_Presentations/tree/main/IMECE26" }
    ]
  },
  {
    area: "Engineering",
    title: "Sea level and seasonal storm surge",
    summary: "Sea Level Detective separates sea-level trends from El Niño at tide gauges; its New York Harbor finding, that June Niño-3.4 predicts winter surge days, became a forecast letter.",
    people: "With Maxim Zyskin and Ningzi Chen.",
    milestones: [
      { date: "2026-11-14", kind: "start", text: "NASA Space Apps Challenge 2026, New York Metro (Team Poseidon SAR)" },
      { date: "2026-11-16", kind: "release", text: "Sea Level Detective website, code and data", url: "https://henry-hanyue-shen.github.io/spaceapps26/" },
      { date: "2026-12-17", kind: "release", text: "Seasonal surge forecast code released (v1.0.0)", url: "https://github.com/Henry-Hanyue-Shen/seasonal-surge" }
    ]
  },
  {
    area: "Engineering",
    title: "Planing equilibrium in Lean",
    summary: "From propulsion work with Stevens Electric Boatworks to a formal proof that Savitsky's 1964 planing equilibrium exists and is unique, including thrust angle and friction.",
    milestones: [
      { date: "2025-09", kind: "start", text: "Joins Stevens Electric Boatworks, unmanned section" },
      { date: "2026-12-23", kind: "release", text: "Lean formalization of the planing equilibrium released", url: "https://github.com/Henry-Hanyue-Shen/savitsky-planing-lean" }
    ]
  },
  {
    area: "Engineering",
    title: "Probabilistic cloud forecasting",
    summary: "PAM fuses Himawari satellite cloud fields with GFS guidance to give 24–72-hour regional cloud-probability forecasts with a model of about 0.59 million parameters.",
    people: "With Xinling Liao.",
    peopleLinks: [{ text: "Xinling Liao", url: "https://github.com/Lfff09" }],
    milestones: [
      { date: "2026-08", kind: "start", text: "Probabilistic Atmospheric Model (PAM)" },
      { date: "2026-08-05", kind: "submitted", text: "AGU26 abstract submitted" },
      { date: "2026-10-01", kind: "accepted", text: "AGU26 online poster accepted" },
      { date: "2026-10-24", kind: "release", text: "PAM model released on Hugging Face", url: "https://huggingface.co/HanyueShen/PAM-Cloud-Forecasting" },
      { date: "2026-11-01", kind: "preprint", text: "Spatial Fusion of Himawari Observations and GFS Guidance for 24–72-Hour Regional Cloud-Probability Forecasting, ESS Open Archive", url: "https://essopenarchive.org/doi/full/10.22541/essoar.15011397/v1" },
      { date: "2026-12-07", kind: "presented", text: "AGU26 online poster IN13C-VR9862", url: "https://agu.confex.com/agu/agu26/meetingapp.cgi/Paper/2070697" }
    ]
  },
  {
    area: "Engineering",
    title: "Hypersonic vehicles in mixed air traffic",
    summary: "Decentralized coordination for civil hypersonic vehicles sharing airspace with subsonic traffic: admission, delay and protocol design in a mixed air transportation corridor.",
    people: "Advised by Jason Rabinovitch (AIRS summer fellowship, Stevens Institute for Artificial Intelligence).",
    milestones: [
      { date: "2026-06", kind: "start", text: "AIRS summer fellowship begins" },
      { date: "2026-11-04", kind: "presented", text: "Poster at the SIAI Seminar Series and AIRS Poster Session", url: "https://events.stevens.edu/events/AjzZLO4YRoqutEUqr08i/QJqsGKAdJAjypMjdXcyZ" },
      { date: "2026-11-09", kind: "submitted", text: "Admission and Delay of Hypersonic Vehicles in a Mixed Air Transportation Corridor submitted to ECC 2027" },
      { date: "2027-03-05", kind: "scheduled", text: "ECC 2027 notification" }
    ]
  }
];
