// The single source of truth for what this site actually offers.
//
// The hero used to assert "20+ Algorithms · 15+ Data Structures · 10k+ Active
// Users · 50+ Visualizations" while the grid 800px below it — rendered from
// this same data — listed thirteen. Counting from the catalogue means the two
// can never disagree again, and adding a visualizer updates the hero for free.

import {
  ArrowLeftRight,
  PanelsLeftRight,
  Layers2,
  SearchCode,
  Link2,
  TreePine,
  Binary,
  Sigma,
  CalendarRange,
  Zap,
  Grid3x3,
  Rows3,
  Route,
  Waypoints,
  Undo2,
  TextSearch,
  ListOrdered,
  Boxes,
  Brain,
  Code2,
  Blocks,
  ChartScatter,
  ChartSpline,
  Scale,
  LocateFixed,
  Minimize2,
  SeparatorVertical,
  Shapes,
  Aperture,
  Radar,
  MemoryStick,
  Plug,
  PlugZap,
  Cpu,
  Crown,
  Database,
  GitBranch,
  GitFork,
  Hash,
  Grid,
  IndianRupee,
  Layers,
  Layers3,
  Split,
  Orbit,
  SplitSquareHorizontal,
  Target,
  LineChart,
  ListTree,
  MailCheck,
  MessageSquareText,
  Network,
  Puzzle,
  RotateCw,
  ScanEye,
  Search,
  SortDesc,
  Table2,
  Trees,
  TrendingDown,
  Workflow,
  DatabaseZap,
  Gamepad2,
  ClipboardList,
  MessageCircle,
  FileText,
  MonitorPlay,
  Server,
  Users,
  Shrink,
} from "lucide-react";
import * as React from "react";

export type CategoryKey = "algorithms" | "dataStructures" | "interviewPatterns" | "machineLearning" | "systemDesign";

export interface Visualization {
  title: string;
  seoTitle?: string;
  description: string;
  icon: React.ReactElement;
  key: string;
  level: "Easy" | "Medium" | "Hard";
  /** A sub-group inside the category (see ML_GROUPS and SD_GROUPS), shown as a subheading. */
  group?: MlGroupKey | SdGroupKey;
  /** System Design building blocks only: a theme (Scaling, Data…) for the directory's filter, once there are many. */
  theme?: string;
}

export type MlGroupKey = "foundations" | "classic" | "deep" | "apps";

/** The three kinds of System Design page: learn a part, see a real system, then build one. */
export type SdGroupKey = "blocks" | "cases" | "lab";

/** The System Design pages in three groups, in the order they are meant to be used. */
export const SD_GROUPS: { key: SdGroupKey; step: string; title: string; blurb: string }[] = [
  { key: "blocks", step: "Learn", title: "Building blocks", blurb: "One idea per page, in this order" },
  { key: "cases", step: "Apply", title: "Case studies", blurb: "A real system, taken apart" },
  { key: "lab", step: "Practice", title: "Playground", blurb: "Build it yourself and load-test it" },
];

/** The Machine Learning & AI pages in four groups, in learning order. */
export const ML_GROUPS: { key: MlGroupKey; title: string; blurb: string }[] = [
  { key: "foundations", title: "Foundations", blurb: "How models learn, how they fail, and how to measure them" },
  { key: "classic", title: "Classic ML", blurb: "Classifiers, ensembles, clustering and dimensionality reduction" },
  { key: "deep", title: "Deep Learning & LLMs", blurb: "From one neuron to the Transformer and how it writes" },
  { key: "apps", title: "LLM Apps & Gen AI", blurb: "Retrieval, agents and the tools that connect them" },
];

/** Split a list into its groups, in ML_GROUPS order; entries without a group come first, ungrouped. */
export function groupVisualizations(list: Visualization[]) {
  const loose = list.filter((v) => !v.group);
  const groups = ML_GROUPS.map((g) => ({ ...g, items: list.filter((v) => v.group === g.key) })).filter((g) => g.items.length);
  return { loose, groups };
}

export interface Category {
  title: string;
  description: string;
  icon: React.ReactElement;
  key: CategoryKey;
}

export const categories: Category[] = [
  {
    title: "Algorithms",
    description: "Master efficient problem solving",
    icon: <Cpu className="h-6 w-6 text-primary" />,
    key: "algorithms",
  },
  {
    title: "Data Structures",
    description: "Build strong foundations",
    icon: <Database className="h-6 w-6 text-primary" />,
    key: "dataStructures",
  },
  {
    title: "Interview Patterns",
    description: "150 classic problems, pattern by pattern",
    icon: <Puzzle className="h-6 w-6 text-primary" />,
    key: "interviewPatterns",
  },
  {
    title: "Machine Learning & AI",
    description: "From gradient descent to attention and RAG",
    icon: <Brain className="h-6 w-6 text-secondary-bright" />,
    key: "machineLearning",
  },
  {
    title: "System Design",
    description: "The building blocks of scalable systems, simulated",
    icon: <Server className="h-6 w-6 text-primary" />,
    key: "systemDesign",
  },
];

export const visualizations: Record<CategoryKey, Visualization[]> = {
  algorithms: [
    { title: "Longest Subarray Sum K", seoTitle: "Longest Subarray Sum K Visualizer", description: "Visualize the longest subarray with sum K using a sliding window. Follow the left and right pointers and see when the window expands or shrinks.", icon: <Code2 />, key: "longestSubarray", level: "Medium" },
    { title: "Spiral Matrix", seoTitle: "Spiral Matrix Traversal Visualizer", description: "Watch spiral matrix traversal step by step. Follow the shrinking boundaries and see how each row and column contributes to the output.", icon: <Grid />, key: "spiralMatrix", level: "Medium" },
    { title: "Rotate Image", seoTitle: "Rotate Matrix 90 Degrees Visualizer", description: "Visualize rotating a matrix 90 degrees in place. Follow the transpose and row reversal steps with an interactive matrix animation.", icon: <RotateCw />, key: "rotateImage", level: "Medium" },
    { title: "Sorting Algorithms", seoTitle: "Sorting Algorithm Visualizer", description: "Visualize bubble sort, selection sort, quicksort and merge sort. Step through comparisons, swaps and array updates to understand each algorithm.", icon: <SortDesc />, key: "sortingAlgorithms", level: "Easy" },
    { title: "Binary Search", seoTitle: "Binary Search Visualizer: Step-by-Step Animation", description: "Explore binary search with an interactive sorted array. Follow low, mid and high pointers, try a target and understand logarithmic search.", icon: <Search />, key: "binarySearch", level: "Easy" },
    { title: "Floyd's Algorithm", seoTitle: "Floyd Cycle Detection Visualizer", description: "Watch Floyd's tortoise and hare algorithm detect a linked list cycle. Step through slow and fast pointers, find the cycle entry or the middle node.", icon: <GitBranch />, key: "hareTortoise", level: "Medium" },
    { title: "Dynamic Programming", seoTitle: "Dynamic Programming Visualizer", description: "Explore dynamic programming with interactive table updates and answer reconstruction. Follow each state transition and see how subproblems build a solution.", icon: <Table2 />, key: "dynamicProgramming", level: "Hard" },
    { title: "Topological Sort", seoTitle: "Topological Sort Visualizer: Kahn's Algorithm", description: "Step through Kahn's topological sort, track in-degrees and detect cycles. Explore union-find with interactive graph examples on CodeQuest101.", icon: <Workflow />, key: "topologicalSort", level: "Hard" },
    { title: "N-Queens", seoTitle: "N-Queens Backtracking Visualizer", description: "Visualize the N-Queens problem with step-by-step backtracking. Watch queen placements, conflicts and undo steps while exploring the search tree.", icon: <Crown />, key: "nQueens", level: "Hard" },
  ],
  dataStructures: [
    { title: "Binary Tree Traversal", seoTitle: "Binary Tree Traversal Visualizer", description: "Explore binary tree traversals with interactive animations. Follow depth-first and breadth-first visits and compare traversal orders.", icon: <Network />, key: "binaryTree", level: "Easy" },
    { title: "Linked List", seoTitle: "Linked List Visualizer", description: "Explore linked list operations with an interactive pointer visualization. See how nodes connect and how links change during each operation.", icon: <GitBranch />, key: "linkedList", level: "Easy" },
    { title: "Stack and Queue", seoTitle: "Stack and Queue Visualizer", description: "Visualize stack and queue operations. Compare LIFO and FIFO behavior, track inserted and removed elements and explore each data structure interactively.", icon: <Layers />, key: "stack", level: "Easy" },
    { title: "Tree Structures", seoTitle: "Binary Search Tree Visualizer", description: "Explore tree insertion, deletion, search and traversal. Watch how binary search tree operations change nodes and follow the explanation for each step.", icon: <Network />, key: "tree", level: "Medium" },
    { title: "Graph Theory", seoTitle: "Graph Algorithm Visualizer: BFS and DFS", description: "Build a graph and explore breadth-first and depth-first traversal. Follow visited nodes and edges to understand how BFS and DFS explore a graph.", icon: <Network />, key: "graph", level: "Hard" },
    { title: "Heaps", seoTitle: "Heap and Priority Queue Visualizer", description: "Explore heap operations with an interactive priority queue visualization. See how parent-child ordering changes during insertion and removal.", icon: <Layers />, key: "heap", level: "Medium" },
    { title: "Trie", seoTitle: "Trie Visualizer: Prefix Tree and Autocomplete", description: "Insert words, search prefixes and explore autocomplete with an interactive trie visualizer. Follow each character through the prefix tree.", icon: <ListTree />, key: "trie", level: "Medium" },
  ],
  interviewPatterns: [
    { title: "Arrays & Hashing", seoTitle: "Arrays and Hashing Interview Pattern Visualizer", description: "Learn arrays and hashing through animated coding interview problems, including Two Sum and anagrams. Compare approaches and explore Python solutions.", icon: <Hash />, key: "arraysHashing", level: "Easy" },
    { title: "Two Pointers", seoTitle: "Two Pointers Visualizer: Step-by-Step Examples", description: "Learn the two pointers technique with interactive palindrome, 3Sum and trapping rain water examples. Follow pointer decisions and compare with brute force.", icon: <ArrowLeftRight />, key: "twoPointers", level: "Medium" },
    { title: "Sliding Window", seoTitle: "Sliding Window Visualizer: Step-by-Step Examples", description: "Explore fixed and variable sliding windows with interactive substring and subarray examples. Follow pointer moves, compare brute force and study Python solutions.", icon: <PanelsLeftRight />, key: "slidingWindow", level: "Medium" },
    { title: "Stack", seoTitle: "Stack Interview Pattern Visualizer", description: "Learn stack interview patterns with animated bracket matching, reverse Polish notation and monotonic stack examples. Explore explanations and Python solutions.", icon: <Layers2 />, key: "stackPattern", level: "Medium" },
    { title: "Binary Search", seoTitle: "Binary Search Interview Pattern Visualizer", description: "Explore binary search interview problems with animated rotated arrays, Koko eating bananas and median examples. Follow the search boundaries step by step.", icon: <SearchCode />, key: "binarySearchPattern", level: "Medium" },
    { title: "Linked List", seoTitle: "Linked List Interview Pattern Visualizer", description: "Learn linked list interview patterns with pointer animations for reversal, cycle detection and LRU cache problems. Explore explanations and Python solutions.", icon: <Link2 />, key: "linkedListPattern", level: "Medium" },
    { title: "Trees", seoTitle: "Tree Interview Pattern Visualizer", description: "Explore tree interview patterns with interactive DFS, BFS, binary search tree and path sum problems. Follow each step and study Python solutions.", icon: <TreePine />, key: "treesPattern", level: "Medium" },
    { title: "Tries", seoTitle: "Trie Interview Pattern Visualizer", description: "Explore trie interview patterns with interactive prefix trees, wildcard search and Word Search II. Follow each letter and study Python solutions.", icon: <TextSearch />, key: "triesPattern", level: "Medium" },
    { title: "Heap / Priority Queue", seoTitle: "Heap and Priority Queue Interview Pattern Visualizer", description: "Explore heap interview patterns with animated top-k, task scheduling and running median problems. Watch values swap up and down and study Python solutions.", icon: <ListOrdered />, key: "heapPattern", level: "Medium" },
    { title: "Backtracking", seoTitle: "Backtracking Interview Pattern Visualizer", description: "Explore backtracking interview patterns with growing recursion trees for subsets, combinations, permutations and N-Queens. Watch choices get made, undone and pruned.", icon: <Undo2 />, key: "backtrackingPattern", level: "Medium" },
    { title: "Graphs", seoTitle: "Graph Interview Pattern Visualizer", description: "Explore graph interview patterns with animated BFS, DFS, union-find and topological sort on grids, courses and word ladders. Study each step and Python solutions.", icon: <Waypoints />, key: "graphsPattern", level: "Medium" },
    { title: "Advanced Graphs", seoTitle: "Advanced Graph Interview Pattern Visualizer", description: "Explore advanced graph interview patterns: Dijkstra, Prim's minimum spanning tree, Bellman-Ford with stops, alien dictionary and itineraries. Follow every heap pop and study Python solutions.", icon: <Route />, key: "advancedGraphsPattern", level: "Medium" },
    { title: "1-D Dynamic Programming", seoTitle: "1-D Dynamic Programming Interview Pattern Visualizer", description: "Explore 1-D dynamic programming interview patterns: climbing stairs, house robber, coin change, word break and more. Watch the table fill and study Python solutions.", icon: <Rows3 />, key: "dp1Pattern", level: "Medium" },
    { title: "2-D Dynamic Programming", seoTitle: "2-D Dynamic Programming Interview Pattern Visualizer", description: "Explore 2-D dynamic programming interview patterns: unique paths, LCS, edit distance, regex matching and burst balloons. Watch each table fill cell by cell.", icon: <Grid3x3 />, key: "dp2Pattern", level: "Medium" },
    { title: "Greedy", seoTitle: "Greedy Interview Pattern Visualizer", description: "Explore greedy interview patterns: Kadane's maximum subarray, jump games, gas station, partition labels and more, each with the reason the greedy choice is safe.", icon: <Zap />, key: "greedyPattern", level: "Medium" },
    { title: "Intervals", seoTitle: "Intervals Interview Pattern Visualizer", description: "Explore interval interview patterns on an animated timeline: insert and merge intervals, meeting rooms and interval queries. Sort, sweep and study Python solutions.", icon: <CalendarRange />, key: "intervalsPattern", level: "Medium" },
    { title: "Math & Geometry", seoTitle: "Math and Geometry Interview Pattern Visualizer", description: "Explore math and geometry interview problems: rotate image, spiral matrix, fast powers, big-number multiplication and detect squares, animated step by step.", icon: <Sigma />, key: "mathPattern", level: "Medium" },
    { title: "Bit Manipulation", seoTitle: "Bit Manipulation Interview Pattern Visualizer", description: "Explore bit manipulation interview problems: XOR tricks, counting and reversing bits, and adding without plus, with every bit shown step by step.", icon: <Binary />, key: "bitsPattern", level: "Medium" },
  ],
  machineLearning: [
    { title: "Gradient Descent", seoTitle: "Gradient Descent Visualizer: Learning Rate and Optimizers", description: "Explore gradient descent with interactive learning rates, loss contours and optimizer comparisons. See how SGD, momentum and Adam move toward a minimum.", icon: <TrendingDown />, key: "gradientDescent", group: "foundations", level: "Easy" },
    { title: "Linear Regression", seoTitle: "Linear Regression Visualizer", description: "Fit a line interactively and explore linear regression. See how predictions, residuals and loss change as the model learns from data.", icon: <LineChart />, key: "linearRegression", group: "foundations", level: "Easy" },
    { title: "Logistic Regression", seoTitle: "Logistic Regression Visualizer: Sigmoid, Log-Loss and Decision Boundaries", description: "See why a straight line fails for yes/no answers and how the sigmoid fixes it. Fit a curve by hand, compare log-loss with squared error, train a decision boundary and read the weights as odds.", icon: <ChartSpline />, key: "logisticRegression", group: "foundations", level: "Easy" },
    { title: "Overfitting & Regularisation", seoTitle: "Overfitting and Regularisation Visualized: Bias–Variance, L1/L2 and Cross-Validation", description: "Watch a model memorise noise, then fix it. Compare training and validation error, see bias and variance, add data, apply L1 and L2 penalties and run k-fold cross-validation step by step.", icon: <Scale />, key: "overfitting", group: "foundations", level: "Medium" },
    { title: "Evaluation Metrics", seoTitle: "Evaluation Metrics Visualizer: Confusion Matrix, Precision, Recall and ROC", description: "Move a threshold and watch a confusion matrix fill. Explore precision, recall, F1, ROC curves, AUC and the accuracy trap on imbalanced data.", icon: <Target />, key: "evaluationMetrics", group: "foundations", level: "Easy" },
    { title: "P vs NP", seoTitle: "P vs NP Visualized: P, NP, NP-Complete and NP-Hard Explained with the Travelling Salesman", description: "Understand the biggest open problem in computer science. Check a route instantly, watch brute force explode, explore the P, NP, NP-complete and NP-hard map, and see a SAT puzzle turn into a Clique.", icon: <Route />, key: "pVsNp", group: "foundations", level: "Easy" },
    { title: "K-Nearest Neighbours", seoTitle: "K-Nearest Neighbours (KNN) Visualizer: Distance, k and the Curse of Dimensionality", description: "Classify a point by asking its nearest neighbours. Move it around, change k and the distance, see why features must be scaled and why distances break down in high dimensions.", icon: <LocateFixed />, key: "knn", group: "classic", level: "Easy" },
    { title: "Naive Bayes", seoTitle: "Naive Bayes Visualizer", description: "Explore a Naive Bayes spam classifier interactively. See how word likelihoods and prior probabilities combine to classify a message.", icon: <MailCheck />, key: "naiveBayes", group: "classic", level: "Easy" },
    { title: "Decision Tree", seoTitle: "Decision Tree Visualizer", description: "Explore decision tree splits, Gini impurity and overfitting interactively. See how feature thresholds divide data and build a classifier.", icon: <GitFork />, key: "decisionTree", group: "classic", level: "Medium" },
    { title: "Random Forest", seoTitle: "Random Forest Visualizer", description: "Explore random forests through interactive decision trees, bootstrap samples and out-of-bag evaluation. See how individual trees vote on a prediction.", icon: <Trees />, key: "randomForest", group: "classic", level: "Medium" },
    { title: "Gradient Boosting", seoTitle: "Gradient Boosting Visualizer", description: "Visualize gradient boosting step by step. See how each new decision tree fits residual errors and improves the combined prediction.", icon: <Layers3 />, key: "gradientBoosting", group: "classic", level: "Medium" },
    { title: "Support Vector Machine", seoTitle: "SVM Visualizer: Margins, Support Vectors, C and the Kernel Trick", description: "Find the widest street between two classes. Turn it yourself, remove points to see which ones matter, soften the margin with C and bend it with polynomial and RBF kernels.", icon: <SeparatorVertical />, key: "svm", group: "classic", level: "Medium" },
    { title: "K-Means Clustering", seoTitle: "K-Means Clustering Visualizer", description: "Explore K-means clustering with interactive points and centroids. Follow cluster assignments and centroid updates to see how unlabeled data forms groups.", icon: <Boxes />, key: "kMeans", group: "classic", level: "Easy" },
    { title: "DBSCAN & Hierarchical Clustering", seoTitle: "DBSCAN and Hierarchical Clustering Visualizer: Density, Noise, Dendrograms and Linkage", description: "Find clusters of any shape. Watch DBSCAN grow clusters from dense points and flag noise, pick ε from the k-distance plot, build a dendrogram merge by merge, cut it, and compare linkages.", icon: <Shapes />, key: "clustering", group: "classic", level: "Medium" },
    { title: "Principal Component Analysis", seoTitle: "PCA Visualizer: Principal Components, Explained Variance and Eigenvectors", description: "Find the directions your data spreads along. Spin a line to the best fit, watch power iteration find it, see why scaling matters and rebuild digits from a few components.", icon: <Minimize2 />, key: "pca", group: "classic", level: "Medium" },
    { title: "Neural Network", seoTitle: "Neural Network Training Visualizer", description: "Train a neural network interactively. Explore forward propagation, backpropagation and weight updates to see how a model learns from data.", icon: <Brain />, key: "neuralNetwork", group: "deep", level: "Hard" },
    { title: "Convolutional Neural Network", seoTitle: "CNN Visualizer: Convolution, Kernels, Pooling and a CNN Trained Live", description: "Slide a kernel over a handwritten digit and see edges light up. Step through stride and padding, pool a feature map, then train a tiny CNN in your browser and watch its filters learn.", icon: <Aperture />, key: "cnn", group: "deep", level: "Medium" },
    { title: "Tokenization", seoTitle: "Tokenization Visualizer: How BPE Turns Text into Tokens", description: "Train a byte-pair-encoding tokenizer merge by merge, then encode your own text into token ids. See why rare words split and why other languages cost more tokens.", icon: <SplitSquareHorizontal />, key: "tokenization", group: "deep", level: "Easy" },
    { title: "Embeddings", seoTitle: "Embeddings Explained: Word Vectors and Cosine Similarity, Visualized", description: "See how words become vectors and why similar meanings sit close together. Explore nearest-neighbour search, cosine similarity, word arithmetic and real MiniLM embeddings on a map.", icon: <ChartScatter />, key: "embeddings", group: "deep", level: "Easy" },
    { title: "Self-Attention", seoTitle: "Self-Attention Visualizer: Query, Key and Value", description: "Explore transformer self-attention with interactive query, key and value matrices. Follow attention scores and see how tokens combine information.", icon: <ScanEye />, key: "attention", group: "deep", level: "Medium" },
    { title: "The Transformer", seoTitle: "Transformer Visualizer: Attention Is All You Need, Step by Step", description: "Follow one sentence through a real Transformer layer: embeddings, positional encoding, multi-head attention, Add & Norm and feed-forward. Explore masking, the full encoder–decoder and the 2017 paper's numbers.", icon: <Blocks />, key: "transformer", group: "deep", level: "Hard" },
    { title: "KV Cache", seoTitle: "KV Cache Visualizer: Why LLMs Generate Text Faster", description: "See why LLMs cache keys and values. Write text with the cache on and off, count the work saved, and watch it fill a graphics card.", icon: <MemoryStick />, key: "kvCache", group: "deep", level: "Medium" },
    { title: "Mixture of Experts", seoTitle: "Mixture of Experts (MoE) Explained: Router, Experts and Load Balancing", description: "See how a mixture of experts makes a huge language model cheap to run. Follow a word through the router, train a tiny model live, fill an expert past its limit, and read the key papers from 1991 to DeepSeek-V3.", icon: <Users />, key: "mixtureOfExperts", group: "deep", level: "Medium" },
    { title: "Next-Token Sampling", seoTitle: "LLM Sampling Visualizer: Temperature, Top-K and Top-P", description: "Explore LLM token sampling with interactive temperature, top-k and top-p controls. Follow logits, softmax probabilities, filtering and the final token draw.", icon: <MessageSquareText />, key: "sampling", group: "deep", level: "Medium" },
    { title: "Decoding: Greedy vs Beam Search", seoTitle: "Beam Search Visualizer: Greedy vs Beam Search Decoding in LLMs", description: "Step through greedy and beam search on a tree of next-word probabilities. See why greedy misses the best sentence, why beams favour short outputs, and how a repetition penalty breaks loops.", icon: <GitFork />, key: "decoding", group: "deep", level: "Medium" },
    { title: "Fine-Tuning & LoRA", seoTitle: "LoRA Visualizer: Fine-Tuning an LLM with Low-Rank Adaptation", description: "See how LoRA and QLoRA fine-tune a large model by training two thin matrices. Change the rank, race full fine-tuning and swap adapters in your browser.", icon: <PlugZap />, key: "lora", group: "deep", level: "Medium" },
    { title: "Quantization", seoTitle: "LLM Quantization Visualizer: Q4_K_M and GGUF Explained", description: "See how quantization shrinks an LLM from 16 bits to 4. Round real numbers, squeeze a network, and find which GGUF file, like Q4_K_M, fits your memory.", icon: <Shrink />, key: "quantization", group: "deep", level: "Medium" },
    { title: "Vector Search", seoTitle: "Vector Search Visualizer: HNSW, NSW, IVF, Product Quantization and LSH", description: "How vector databases find nearest neighbours without checking everything. Step through HNSW, escape an NSW dead end, probe IVF cells, compress with PQ and compare recall against cost.", icon: <Radar />, key: "vectorSearch", group: "apps", level: "Hard" },
    { title: "RAG: Retrieval-Augmented Generation", seoTitle: "RAG Visualizer: Embeddings, Similarity Search and the Full Pipeline", description: "Learn RAG step by step with real embeddings and visual similarity search. Explore chunking, retrieval, prompts and cited answers in an offline teaching playground.", icon: <Workflow />, key: "rag", group: "apps", level: "Medium" },
    { title: "Advanced RAG", seoTitle: "Advanced RAG: Interactive Chapter Studio", description: "Build a deeper understanding of RAG in eight compact chapters. Explore text preparation, dense and sparse retrieval, hybrid search, reranking, query strategies, GraphRAG and evidence evaluation.", icon: <Waypoints />, key: "advancedRag", group: "apps", level: "Hard" },
    { title: "AI Agents & Tool Calling", seoTitle: "AI Agents and Tool Calling: Interactive Chapter Studio", description: "Follow tool calls, explore agent memory and retries, and configure a simulated agent in an interactive visual builder.", icon: <Workflow />, key: "aiAgents", group: "apps", level: "Medium" },
    { title: "MCP: Model Context Protocol", seoTitle: "What Is MCP? The Model Context Protocol Explained", description: "A short, direct guide to MCP: what it is, the host, client and server roles, tools, resources and prompts, one tool call message by message, and the protocol's safety principles.", icon: <Plug />, key: "mcp", group: "apps", level: "Easy" },
  ],
  systemDesign: [
    { title: "Caching", seoTitle: "Caching in System Design: LRU, LFU, Cache-Aside and TTL, Simulated", description: "Send live traffic through a cache in front of a database and watch hit rate, latency and the database queue. Compare LRU, LFU and FIFO, and see what writes do to stale data.", icon: <DatabaseZap />, key: "caching", group: "blocks", level: "Easy" },
    { title: "Load Balancing", seoTitle: "Load Balancing: Round Robin, Least Connections and Power of Two Choices, Simulated", description: "Spread live traffic over a fleet of servers and compare round robin, random, least busy and best of two. Slow a server down or crash one and watch p99, failures and health checks.", icon: <Split />, key: "loadBalancing", group: "blocks", level: "Easy" },
    { title: "Consistent Hashing", seoTitle: "Consistent Hashing: the Hash Ring, Virtual Nodes and Sharding, Interactive", description: "Put servers and keys on a hash ring, add or remove a server and count the keys that move, compared with hash mod N. Then see virtual nodes even out the load, and why a hot key still lands on one server.", icon: <Orbit />, key: "consistentHashing", group: "blocks", level: "Medium" },
    { title: "Case Study: Design UPI", seoTitle: "UPI System Design: How India's Payment System Works, Step by Step", description: "Follow one UPI payment through ten messages and two banks, then break it: pick a failure, decide what to do and see whether money appears or vanishes. With real volumes, settlement, retry storms and an interview plan.", icon: <IndianRupee />, key: "upi", group: "cases", level: "Medium" },
    { title: "Case Study: Design WhatsApp", seoTitle: "WhatsApp System Design: How a Message Is Delivered, Step by Step", description: "Follow one message from Asha's phone to Ravi's phone and laptop, tick by tick, then break it: offline phones, lost replies and crashed servers. With group fan-out, the reconnect storm, real scale and an interview plan.", icon: <MessageCircle />, key: "whatsapp", group: "cases", level: "Medium" },
    { title: "Case Study: Design YouTube", seoTitle: "YouTube System Design: How a Video Is Uploaded, Encoded and Streamed", description: "Follow one video from Priya's phone to Kabir's: a resumable upload, encoding into every size, and caches inside internet providers. Then break it, drive the player through a tunnel, and see real scale and an interview plan.", icon: <MonitorPlay />, key: "youtube", group: "cases", level: "Medium" },
    { title: "Case Study: Design Google Docs", seoTitle: "Google Docs System Design: How Two People Edit One Document", description: "Watch two people type in the same document at the same moment, step by step, then type it yourself: take one person offline and see the text merge. With lost replies, a server crash, four ways to merge and an interview plan.", icon: <FileText />, key: "googleDocs", group: "cases", level: "Hard" },
    { title: "System Design Playground", seoTitle: "System Design Playground: Build, Load-Test and Fix a Design", description: "Build a web service from users, a load balancer, app servers, a cache and a database, send simulated traffic through it and beat challenges: scale out, fix a database bottleneck, survive a crash and a traffic spike.", icon: <Gamepad2 />, key: "playground", group: "lab", level: "Medium" },
    { title: "Design Problems", seoTitle: "System Design Practice Problems: Design It, Then Load-Test It", description: "Practice system design like coding problems. Read a brief, design the system from an empty canvas, and submit it to a simulator that tests it against traffic spikes and failures within a budget.", icon: <ClipboardList />, key: "designProblems", group: "lab", level: "Medium" },
  ],
};

/**
 * Every route key the catalogue offers.
 *
 * `App.tsx` builds its route table as a Record over this, so a catalogue entry
 * with no route — or a route whose path is misspelled — is a compile error
 * rather than a blank page.
 */
export type VisualizationKey =
  | "longestSubarray" | "spiralMatrix" | "rotateImage" | "sortingAlgorithms"
  | "binarySearch" | "hareTortoise" | "dynamicProgramming" | "topologicalSort"
  | "nQueens"
  | "arraysHashing" | "twoPointers" | "slidingWindow" | "stackPattern" | "binarySearchPattern" | "linkedListPattern" | "treesPattern" | "triesPattern" | "heapPattern" | "backtrackingPattern" | "graphsPattern" | "advancedGraphsPattern" | "dp1Pattern" | "dp2Pattern" | "greedyPattern" | "intervalsPattern" | "mathPattern" | "bitsPattern"
  | "binaryTree" | "linkedList" | "stack" | "tree" | "graph" | "heap" | "trie"
  | "neuralNetwork" | "gradientDescent" | "linearRegression" | "logisticRegression" | "overfitting" | "knn" | "pca" | "svm" | "kMeans" | "clustering" | "cnn" | "attention" | "sampling" | "decoding" | "decisionTree" | "naiveBayes" | "randomForest" | "gradientBoosting" | "evaluationMetrics" | "pVsNp" | "tokenization" | "embeddings" | "vectorSearch" | "transformer" | "mixtureOfExperts" | "kvCache" | "lora" | "quantization" | "rag" | "advancedRag" | "aiAgents" | "mcp"
  | "caching"
  | "loadBalancing"
  | "consistentHashing"
  | "playground"
  | "designProblems"
  | "upi"
  | "whatsapp"
  | "youtube"
  | "googleDocs";

export const allVisualizations: Visualization[] = [
  ...visualizations.algorithms,
  ...visualizations.dataStructures,
  ...visualizations.interviewPatterns,
  ...visualizations.machineLearning,
  ...visualizations.systemDesign,
];

/**
 * Counted, not claimed. Every figure the hero shows comes from here, so the
 * only way to change a number on the landing page is to change the catalogue.
 */
export const catalogStats: { label: string; value: string }[] = [
  { label: "Algorithms", value: String(visualizations.algorithms.length) },
  { label: "Data Structures", value: String(visualizations.dataStructures.length) },
  { label: "Interview Patterns", value: String(visualizations.interviewPatterns.length) },
  { label: "ML & AI", value: String(visualizations.machineLearning.length) },
  { label: "Visualizations", value: String(allVisualizations.length) },
];
