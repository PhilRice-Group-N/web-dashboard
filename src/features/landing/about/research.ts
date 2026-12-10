/**
 * Research design shown on the About page. Text is from the team's research paper; edit it here.
 * Citation markers like [1] in `problem` link to the matching entry in `references`.
 */
export const RESEARCH = {
  title: 'GrainVision: A Dual-Spectrum RGB-NIR Early-Fusion Framework for Automated Rice Grain Chalkiness Quantification and NCT-Aligned Quality Classification',

  problem: [
    'Under Chapter XVI of the Rice National Cooperative Testing (NCT) Manual and PNS/BAFS 290:2025, a milled kernel is chalky when one-half or more of it looks opaque. Evaluators pick such kernels by eye from a 10 g sample and weigh them. The task is slow, labor-intensive, and eye-straining, and each evaluator decides where the opaque region ends, so it lacks a standardized, objective quantitative descriptor of chalky damage [1].',
    'Automation faces two gaps. RGB imaging gives limited contrast for opacity inside the endosperm, and most deep learning methods assign a coarse "chalky" or "non-chalky" label to the whole grain without locating chalky pixels, so they cannot report how much of each kernel is chalky [2]. The predecessor CIT-U prototype shared both gaps, using two unaligned YOLO11n-seg models on a static tray and mean IR intensity as a rough proxy. The problem is thus the lack of a low-cost, non-destructive, embedded system that measures the chalky fraction of every kernel and applies the 50% criterion consistently.',
  ],

  generalObjective:
    'To design, develop, and evaluate an embedded RGB-NIR imaging system that automatically measures the chalky-area ratio of each milled rice kernel and classifies it against the 50% chalkiness criterion of the Rice NCT Manual and PNS/BAFS 290:2025.',

  specificObjectives: [
    {
      code: 'SO1',
      text: 'Upgrade the slit hopper, dual vibration levelers, and indexed belt conveyor, and tune feed settings to present a repeatable, non-overlapping single layer of kernels.',
    },
    {
      code: 'SO2',
      text: 'Capture white-light and 850 nm NIR frames in sequence with one camera and align them by OpenCV ECC registration into 4-channel [R, G, B, NIR] images, measuring residual error in pixels.',
    },
    { code: 'SO3', text: 'Annotate a 4-channel dataset of NSIC cultivars and adapt YOLO26n-seg to segment whole grains and chalky regions in one pass.' },
    {
      code: 'SO4',
      text: 'Compare four models (RGB-only, NIR-only, dual-branch, early fusion) and two quantification paradigms (end-to-end vs. two-stage NIR thresholding) on accuracy, R_chalk error, latency, and memory.',
    },
    { code: 'SO5', text: 'Validate classifications at R_chalk ≥ 0.50 against reference human evaluators, with threshold sensitivity from 0.40 to 0.60.' },
  ],

  /** IEEE style. `url` is shown after "Available:" as a link. */
  references: [
    {
      n: 1,
      text: 'N. Sapkal et al., "A quantitative descriptor for chalky and discoloration damage in rice grains," J. Food Qual., vol. 2026, Art. no. 5483407, 2026, doi: 10.1155/jfq/5483407. [Online].',
      url: 'https://onlinelibrary.wiley.com/doi/full/10.1155/jfq/5483407',
    },
    {
      n: 2,
      text: 'J. Zhao et al., "DualBranch-YDNet: A dual-stream deep segmentation framework for accurate rice chalkiness detection," Appl. Soft Comput., vol. 191, Art. no. 114690, 2026, doi: 10.1016/j.asoc.2026.114690. [Online].',
      url: 'https://www.sciencedirect.com/science/article/pii/S1568494626001389',
    },
  ],
}
