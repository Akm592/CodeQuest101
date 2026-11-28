// "Is it right for your data?": the same short card on every model page, so a
// reader can tell at a glance which kinds of data a model suits, how much it
// needs, what preparation it wants and what to try instead.
//
// Kept as data, not prose in each page, so every card has the same shape and
// a test can check that every model page has one. The guidance is standard
// textbook practice (scikit-learn's user guide, ISLR, CS231n); where a page's
// own demo shows the point, the card says so.

import type { VisualizationKey } from "../../components/homepage/catalog";

export type DataKind = "tabular" | "text" | "images" | "sequences";
export type Fit = "good" | "work" | "poor";

export const DATA_KINDS: { key: DataKind; label: string; examples: string }[] = [
  { key: "tabular", label: "Tables", examples: "spreadsheets, databases, CSVs" },
  { key: "text", label: "Text", examples: "emails, reviews, documents" },
  { key: "images", label: "Images", examples: "photos, scans, video frames" },
  { key: "sequences", label: "Audio & time series", examples: "sound, sensors, prices over time" },
];

export const FIT_LABEL: Record<Fit, string> = { good: "Great fit", work: "With work", poor: "Not a fit" };

export interface DataFit {
  /** What it produces. */
  task: string;
  suits: Record<DataKind, { fit: Fit; note: string }>;
  size: string;
  prep: string;
  patterns: string;
  explain: string;
  useWhen: string;
  avoidWhen: string;
  instead: { key: VisualizationKey; why: string }[];
}

export const DATA_FIT: Partial<Record<VisualizationKey, DataFit>> = {
  linearRegression: {
    task: "Predicts a number (a price, a temperature, sales).",
    suits: {
      tabular: { fit: "good", note: "Numeric columns with a roughly straight-line link to the target." },
      text: { fit: "work", note: "Only after turning text into numbers, such as word counts." },
      images: { fit: "poor", note: "A pixel's brightness isn't linearly related to what the picture shows." },
      sequences: { fit: "work", note: "With hand-made features such as yesterday's value or the month." },
    },
    size: "Works on a few dozen rows and scales to millions.",
    prep: "Turn categories into 0/1 columns, fill in missing values, and scale features if you add regularisation. Outliers pull the line hard.",
    patterns: "Straight-line relationships. Curves and interactions only if you add them as features (x², x·y).",
    explain: "Yes: each weight is how much the prediction changes when that feature goes up by one.",
    useWhen: "You need a fast, explainable number forecast and the relationship is close to a straight line.",
    avoidWhen: "The target depends on features in curved or tangled ways you can't write down as features.",
    instead: [
      { key: "gradientBoosting", why: "learns curves and interactions by itself" },
      { key: "randomForest", why: "little tuning, handles non-linear tables" },
    ],
  },
  logisticRegression: {
    task: "Predicts a class (yes/no, or a few options), with a probability.",
    suits: {
      tabular: { fit: "good", note: "A strong, honest baseline for any yes/no question on a table." },
      text: { fit: "good", note: "On word counts or TF-IDF it's a classic, hard-to-beat text baseline." },
      images: { fit: "poor", note: "One straight boundary in pixel space can't recognise shapes." },
      sequences: { fit: "work", note: "With hand-made summary features of the sequence." },
    },
    size: "From a few hundred rows to millions; trains in seconds.",
    prep: "Scale features (it uses regularisation), turn categories into 0/1 columns, fill in missing values.",
    patterns: "One straight boundary between classes. Curved boundaries only via added features.",
    explain: "Yes: each weight is the change in log-odds; e^weight is an odds ratio.",
    useWhen: "You want a baseline classifier with well-calibrated probabilities you can explain: credit risk, medical risk, churn.",
    avoidWhen: "The classes are separated by curved or tangled boundaries.",
    instead: [
      { key: "gradientBoosting", why: "curved boundaries on tables" },
      { key: "svm", why: "curved boundaries with kernels on smaller data" },
    ],
  },
  knn: {
    task: "Predicts a class or a number by asking the most similar examples.",
    suits: {
      tabular: { fit: "good", note: "When there are few features and similar rows really have similar labels." },
      text: { fit: "work", note: "On embeddings, where nearby vectors mean similar meaning." },
      images: { fit: "work", note: "On embeddings from a trained network; raw pixel distances mislead." },
      sequences: { fit: "work", note: "With a sequence-aware distance: 1-nearest-neighbour with dynamic time warping is a classic, strong time-series baseline." },
    },
    size: "Small to medium. Every prediction compares against all stored rows, unless you use a vector index.",
    prep: "Scaling is essential: distances are dominated by the feature with the biggest units. Numbers only; fill in missing values.",
    patterns: "Any shape of boundary, learned locally from the neighbours.",
    explain: "Partly: “these 5 most similar cases were mostly yes”.",
    useWhen: "Data is small, features are few and similarity is meaningful; recommendations and lookups over embeddings.",
    avoidWhen: "There are many features (distances stop meaning anything), or millions of rows without an index.",
    instead: [
      { key: "vectorSearch", why: "fast neighbours over millions of vectors" },
      { key: "randomForest", why: "many features, no scaling" },
    ],
  },
  naiveBayes: {
    task: "Predicts a class, with a probability.",
    suits: {
      tabular: { fit: "work", note: "With categorical or binned features; numbers need a distribution, such as Gaussian." },
      text: { fit: "good", note: "Spam filters, topic and sentiment: word counts are exactly what it was made for." },
      images: { fit: "poor", note: "Pixels are strongly linked to their neighbours, breaking its main assumption." },
      sequences: { fit: "poor", note: "It ignores order completely." },
    },
    size: "Tiny to huge; trains in a single pass over the data.",
    prep: "Word counts for text, with smoothing for unseen words. No scaling needed.",
    patterns: "Assumes features are independent within each class. Its probabilities are often overconfident, though its rankings are useful.",
    explain: "Yes: you can list the words that pushed a message towards spam.",
    useWhen: "You have text and little data or time, or want a fast baseline to beat.",
    avoidWhen: "Features are strongly correlated, or you need trustworthy probabilities.",
    instead: [
      { key: "logisticRegression", why: "the other classic text baseline, better calibrated" },
      { key: "transformer", why: "understands word order and meaning, given enough data or a pretrained model" },
    ],
  },
  decisionTree: {
    task: "Predicts a class or a number with a flowchart of yes/no questions.",
    suits: {
      tabular: { fit: "good", note: "Mixed, messy tables: numbers and categories side by side." },
      text: { fit: "poor", note: "Thousands of sparse word columns make deep, brittle trees." },
      images: { fit: "poor", note: "One pixel at a time is the wrong question to ask of a picture." },
      sequences: { fit: "work", note: "With lag features such as last week's value." },
    },
    size: "Small to medium. On its own it overfits easily.",
    prep: "No scaling. scikit-learn needs categories encoded as numbers; some libraries take them directly.",
    patterns: "Step-shaped, axis-aligned rules and interactions. Poor at smooth or diagonal boundaries, and it can't predict beyond the values it saw.",
    explain: "Yes, fully: you can read the rules aloud.",
    useWhen: "A person must be able to follow the decision: loan approvals, triage checklists.",
    avoidWhen: "You need top accuracy, or smooth trends and extrapolation.",
    instead: [
      { key: "randomForest", why: "many trees, much more stable" },
      { key: "gradientBoosting", why: "usually the most accurate on tables" },
    ],
  },
  randomForest: {
    task: "Predicts a class or a number by a vote of many trees.",
    suits: {
      tabular: { fit: "good", note: "A strong default on tables with almost no tuning." },
      text: { fit: "work", note: "Works on word counts, but linear models usually match it for less." },
      images: { fit: "poor", note: "Can't learn shapes from pixels." },
      sequences: { fit: "work", note: "With lag and calendar features; it can't extend a trend into the future." },
    },
    size: "Hundreds to millions of rows.",
    prep: "No scaling, few settings to tune. Encode categories for scikit-learn.",
    patterns: "Non-linear relationships and interactions. Predictions stay within the range of the training targets.",
    explain: "Partly: feature importances, but no single rule to read.",
    useWhen: "You want strong results on a table quickly, with little tuning.",
    avoidWhen: "Data is images, raw text or audio, or the future will go beyond the values seen in training.",
    instead: [
      { key: "gradientBoosting", why: "usually a little more accurate, with more tuning" },
      { key: "decisionTree", why: "when you need one readable tree" },
    ],
  },
  gradientBoosting: {
    task: "Predicts a class or a number with trees that fix each other's mistakes.",
    suits: {
      tabular: { fit: "good", note: "Usually the most accurate choice on tables (XGBoost, LightGBM, CatBoost)." },
      text: { fit: "work", note: "On word counts or embeddings, but neural models lead on language." },
      images: { fit: "poor", note: "Can't learn shapes from pixels." },
      sequences: { fit: "work", note: "A forecasting-competition favourite, with lag and calendar features." },
    },
    size: "Thousands to millions of rows; on tiny data it overfits without care.",
    prep: "No scaling. LightGBM and XGBoost handle missing values themselves; CatBoost handles categories.",
    patterns: "Complex non-linear interactions. Like all trees, it can't extrapolate beyond the training range.",
    explain: "Partly: feature importances and SHAP values.",
    useWhen: "Accuracy on a table matters most: fraud, ranking, pricing, risk.",
    avoidWhen: "The data is images, raw text or audio, or you need a model a person can read.",
    instead: [
      { key: "randomForest", why: "less tuning, harder to overfit" },
      { key: "neuralNetwork", why: "when inputs are embeddings or the data is huge" },
    ],
  },
  svm: {
    task: "Predicts a class (and, as SVR, a number) with the widest-margin boundary.",
    suits: {
      tabular: { fit: "good", note: "Small to medium tables, especially with many features." },
      text: { fit: "good", note: "A linear SVM on TF-IDF was the text-classification standard for years." },
      images: { fit: "work", note: "On features from a trained network, not raw pixels." },
      sequences: { fit: "work", note: "With hand-made features or special kernels." },
    },
    size: "Small to medium: a kernel SVM slows down sharply beyond about 100,000 rows. Linear SVMs scale further.",
    prep: "Scaling is essential: the margin is a distance. Numbers only. Tune C (and γ for RBF).",
    patterns: "A straight boundary, or curved ones with polynomial and RBF kernels.",
    explain: "Partly: a linear SVM has readable weights; a kernel SVM doesn't. No probabilities without extra calibration.",
    useWhen: "Data is small to medium with many features and a clean gap between classes, such as text classification.",
    avoidWhen: "You have hundreds of thousands of rows, need probabilities, or the classes overlap heavily.",
    instead: [
      { key: "logisticRegression", why: "probabilities, scales to huge data" },
      { key: "gradientBoosting", why: "large tables with complex patterns" },
    ],
  },
  kMeans: {
    task: "Splits unlabelled data into k groups.",
    suits: {
      tabular: { fit: "good", note: "Numeric columns with compact, similar-sized groups: customer segments." },
      text: { fit: "work", note: "On embeddings or TF-IDF vectors, to group documents by topic." },
      images: { fit: "work", note: "On embeddings to group pictures, or on pixel colours to reduce a palette." },
      sequences: { fit: "work", note: "On summary features, or with a sequence-aware distance such as dynamic time warping; plain distances don't line up shifted sequences." },
    },
    size: "Small to huge (mini-batch K-Means handles millions).",
    prep: "Scaling is essential; numbers only. You must choose k.",
    patterns: "Round, similar-sized clusters. It always assigns every point, outliers included.",
    explain: "Yes: each cluster is summarised by its centre.",
    useWhen: "You roughly know how many groups to expect and they're blob-shaped.",
    avoidWhen: "Clusters are curved, nested or very different in size or density, or the data has outliers.",
    instead: [
      { key: "clustering", why: "any shape, unknown number of groups, flags noise" },
      { key: "pca", why: "to see the structure in 2-D first" },
    ],
  },
  clustering: {
    task: "Finds groups in unlabelled data: DBSCAN by density (with noise), hierarchical as a tree.",
    suits: {
      tabular: { fit: "good", note: "Numeric data with few dimensions, and map coordinates." },
      text: { fit: "work", note: "On embeddings, usually after reducing them to a few dimensions." },
      images: { fit: "work", note: "On embeddings, not pixels." },
      sequences: { fit: "work", note: "On summary features, or with a sequence-aware distance such as dynamic time warping; plain distances don't line up shifted sequences." },
    },
    size: "DBSCAN: up to millions of points in low dimensions with a spatial index. Hierarchical: up to about 10,000 points.",
    prep: "Scale features. Choose ε and minPts (DBSCAN) or a linkage and a cut (hierarchical).",
    patterns: "DBSCAN: clusters of any shape, plus noise. Hierarchical: nested groups at every scale.",
    explain: "Partly: the dendrogram shows how groups join; DBSCAN marks the outliers.",
    useWhen: "You don't know how many groups there are, the shapes are odd, or you want outliers flagged: GPS stops, fraud rings.",
    avoidWhen: "The data has many dimensions, the clusters have very different densities, or (for hierarchical) it's large.",
    instead: [
      { key: "kMeans", why: "round groups, big data, k known" },
      { key: "pca", why: "reduce dimensions before clustering" },
    ],
  },
  pca: {
    task: "Compresses many features into a few, to visualise, denoise or speed up other models. It doesn't predict anything itself.",
    suits: {
      tabular: { fit: "good", note: "Many correlated numeric columns: survey scores, sensor readings." },
      text: { fit: "work", note: "On embeddings, to plot them. On sparse word counts people use its uncentred cousin, truncated SVD (known as LSA)." },
      images: { fit: "good", note: "Pixels are highly correlated; this page rebuilds digits from a few components." },
      sequences: { fit: "work", note: "On windows of the series, or to compress many sensors recorded together. It ignores order by itself." },
    },
    size: "Any size; randomised PCA handles very large data.",
    prep: "Always centre. Standardise when features have different units. Numbers only.",
    patterns: "Straight-line directions of spread only. Curved structure needs t-SNE, UMAP or an autoencoder.",
    explain: "Partly: each component is a weighted mix of the original features.",
    useWhen: "You have too many correlated features, want a 2-D picture of the data, or a faster model.",
    avoidWhen: "The structure is curved, individual features must stay interpretable, or the data is categorical.",
    instead: [
      { key: "embeddings", why: "learned, non-linear representations" },
      { key: "clustering", why: "when the goal is finding groups" },
    ],
  },
  neuralNetwork: {
    task: "Predicts a class or a number by learning layers of features.",
    suits: {
      tabular: { fit: "work", note: "It works, but tree ensembles usually win on ordinary tables." },
      text: { fit: "work", note: "On embeddings; for raw text, use a Transformer." },
      images: { fit: "work", note: "On raw pixels it ignores the picture's layout; a CNN does much better." },
      sequences: { fit: "work", note: "On fixed-length windows; Transformers handle sequences properly." },
    },
    size: "Thousands of examples at least; it keeps improving with more.",
    prep: "Scale inputs, encode categories, and tune the learning rate, size and regularisation.",
    patterns: "Any smooth function, given enough units and data.",
    explain: "No: the weights don't map to readable rules.",
    useWhen: "There are many examples and the inputs are already good numeric vectors, such as embeddings or sensor features.",
    avoidWhen: "The data is a small table, or you must explain each decision.",
    instead: [
      { key: "gradientBoosting", why: "the better default on tables" },
      { key: "cnn", why: "for images and other grids" },
    ],
  },
  cnn: {
    task: "Recognises patterns in grids: classifies images, finds objects, reads signals.",
    suits: {
      tabular: { fit: "poor", note: "Columns in a table have no neighbours, so sliding kernels make no sense." },
      text: { fit: "work", note: "1-D CNNs work, but Transformers are now the standard for language." },
      images: { fit: "good", note: "What they were built for: photos, scans, video frames." },
      sequences: { fit: "good", note: "Audio spectrograms and sensor signals, with 1-D or 2-D kernels." },
    },
    size: "Thousands of labelled images if you start from a pretrained network; far more from scratch.",
    prep: "Resize and normalise pixels; augment with shifts, flips and crops. This page's tiny CNN overfits 500 digits.",
    patterns: "Local patterns anywhere in the grid, built up into parts and objects. Handles shifts, not rotations or scaling.",
    explain: "No, though saliency maps show which pixels mattered.",
    useWhen: "Data lies on a grid: images, video, spectrograms, satellite tiles, game boards.",
    avoidWhen: "Data is a table, or you have few images and no pretrained model.",
    instead: [
      { key: "transformer", why: "Vision Transformers, given lots of data" },
      { key: "gradientBoosting", why: "for tables" },
    ],
  },
  transformer: {
    task: "Models sequences: generates and understands text, translates, and more.",
    suits: {
      tabular: { fit: "work", note: "Tabular Transformers exist (FT-Transformer, TabPFN), but tree ensembles still usually win on ordinary tables." },
      text: { fit: "good", note: "The architecture behind every modern language model." },
      images: { fit: "good", note: "Vision Transformers cut pictures into patches; they need lots of data or pretraining." },
      sequences: { fit: "good", note: "Audio, code, DNA and time series as token sequences." },
    },
    size: "Enormous from scratch; normally you start from a pretrained model and fine-tune or prompt it.",
    prep: "Tokenise the input. Use a pretrained model and its tokenizer.",
    patterns: "Relationships between any two positions, however far apart.",
    explain: "No; attention weights give only a partial view.",
    useWhen: "Working with language or other long sequences, ideally building on a pretrained model.",
    avoidWhen: "You have a small table, tight compute or latency limits, or little data and no pretrained model.",
    instead: [
      { key: "cnn", why: "images on less data and compute" },
      { key: "rag", why: "when an LLM must answer from your own documents" },
    ],
  },
};
