// "How it works" for the Machine Learning & AI pages.
//
// Each guide's stages line up one-to-one with its step generator's `phase`, so
// the stage mapping is just the phase. guides.test.ts runs the pages' default
// inputs through the generators to prove every stage is reached.

import type { AttentionStep } from "../ml/attention";
import type { BpeStep } from "../ml/bpe";
import type { AggloStep, DbscanStep } from "../ml/clustering";
import type { ConvStep } from "../ml/cnn";
import type { TreeStep } from "../ml/decisionTree";
import type { EmbedStep } from "../ml/embeddings";
import type { Gd1dStep } from "../ml/gd1d";
import type { GdStep } from "../ml/gradientDescent";
import type { BoostStep } from "../ml/gradientBoosting";
import type { KMeansStep } from "../ml/kMeans";
import type { LrStep } from "../ml/linearRegression";
import type { TrainStep as LogisticStep } from "../ml/logistic";
import type { CvStep } from "../ml/overfitting";
import type { KnnStep } from "../ml/knn";
import type { PcaStep } from "../ml/pca";
import type { SvmTrainStep } from "../ml/svm";
import type { HnswStep } from "../ml/vectorSearch";
import type { MetricStep } from "../ml/metrics";
import type { MlpStep } from "../ml/mlp";
import type { NbStep } from "../ml/naiveBayes";
import type { ForestStep } from "../ml/randomForest";
import type { SamplingStep } from "../ml/sampling";
import type { DecodeStep } from "../ml/decoding";
import type { GenStep } from "../ml/kvCache";
import type { LayerStep as LoraStep } from "../ml/lora";
import type { BlockStep } from "../ml/quantization";
import type { RouteStep } from "../ml/moe";
import type { LayerStep } from "../ml/transformer";
import bpeTokenizerPy from "./python/bpe_tokenizer.py?raw";
import clusteringPy from "./python/clustering.py?raw";
import cnnPy from "./python/cnn.py?raw";
import decisionTreePy from "./python/decision_tree.py?raw";
import embeddingsPy from "./python/embeddings.py?raw";
import evaluationMetricsPy from "./python/evaluation_metrics.py?raw";
import gradientBoostingPy from "./python/gradient_boosting.py?raw";
import gradientDescentPy from "./python/gradient_descent.py?raw";
import kMeansPy from "./python/k_means.py?raw";
import linearRegressionPy from "./python/linear_regression.py?raw";
import logisticRegressionPy from "./python/logistic_regression.py?raw";
import overfittingPy from "./python/overfitting.py?raw";
import knnPy from "./python/knn.py?raw";
import pcaPy from "./python/pca.py?raw";
import svmPy from "./python/svm.py?raw";
import vectorSearchPy from "./python/vector_search.py?raw";
import naiveBayesPy from "./python/naive_bayes.py?raw";
import randomForestPy from "./python/random_forest.py?raw";
import samplingPy from "./python/sampling.py?raw";
import mixtureOfExpertsPy from "./python/mixture_of_experts.py?raw";
import kvCachePy from "./python/kv_cache.py?raw";
import loraPy from "./python/lora.py?raw";
import quantizationPy from "./python/quantization.py?raw";
import decodingPy from "./python/decoding.py?raw";
import selfAttentionPy from "./python/self_attention.py?raw";
import tinyMlpPy from "./python/tiny_mlp.py?raw";
import transformerLayerPy from "./python/transformer_layer.py?raw";
import type { AlgorithmGuide } from "./types";

const ML_HEADING = "Where you'll meet it";

export const gradientDescentGuide: AlgorithmGuide = {
  title: "Gradient Descent",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A model learns by adjusting its settings, called weights, to make its mistakes smaller. Picture the mistakes as a hilly landscape: each spot is one choice of weights, and the height is how wrong the model is there. Learning means finding a low spot.",
    "Imagine standing on that hill in thick fog. You can't see the bottom, but you can feel which way the ground slopes under your feet. So you step against the gradient, feel again, and repeat. The learning rate multiplies the gradient to set the move; a large move can land uphill.",
    "The learning rate is the one setting that matters most. Too small and you crawl; too big and you jump past the bottom and land higher up the other side, again and again, until you fly off. Improvements like momentum and Adam change how big each step is and which way it points, but the idea stays the same.",
  ],
  whenToUse: [
    "Training almost every model: linear and logistic regression, neural networks, and large language models all learn by some form of gradient descent.",
    "Variants you'll hear about: stochastic (SGD, one mini-batch at a time), momentum, and Adam, which adapts the step size per weight.",
    "Interview favourites: “why is my loss going up?” (learning rate too high), “why does training stall?” (too low, a flat region, or a local minimum).",
  ],
  stages: [
    { id: "start", title: "Pick a starting point", detail: "Models start from random weights. Here you can click the map to choose where to drop the ball.", pseudo: "w = initial_guess" },
    { id: "slope", title: "Measure the slope", detail: "The gradient says how fast the loss grows in each direction. The arrow points the way we'll move: straight downhill, against the gradient.", pseudo: "g = grad(loss, w)" },
    { id: "move", title: "Step downhill", detail: "Move by learning rate × gradient. With momentum, add most of the previous move too, so the ball keeps rolling.", pseudo: "w = w - lr * g" },
    { id: "stop", title: "Stop near a stationary point (or out of steps)", detail: "We stop when the gradient is small or we hit the step limit. A small gradient can occur at a minimum, maximum or saddle; reaching the limit does not prove convergence.", pseudo: "if norm(g) < tol or step limit reached: stop" },
    { id: "diverged", title: "Or: it blew up", detail: "Each step overshot so far that the loss grew instead of shrinking. The fix is a smaller learning rate.", pseudo: "loss → ∞  (lr too big)" },
  ],
  legend: [
    { tone: "current", label: "Current position" },
    { tone: "compare", label: "Downhill direction" },
    { tone: "visited", label: "Path so far" },
    { tone: "found", label: "Minimum" },
  ],
  complexity: {
    time: "O(steps × cost of one gradient)",
    space: "O(number of weights)",
    why: "Each step needs one gradient computation. For a neural network that's one forward and one backward pass over the data (or a mini-batch of it).",
  },
  pitfalls: [
    "A learning rate that works on one problem can blow up on another: the safe limit depends on how steep the steepest direction is (here, 2 ÷ curvature).",
    "A falling loss doesn't mean you found the best answer. On “Two valleys”, plain descent at a small learning rate settles in the shallower valley: a local minimum. The learning rate and momentum both change which valley you end in.",
    "Features on very different scales make a narrow valley. Standardising inputs (as the regression page does) rounds it out so plain descent works.",
  ],
  tryThis: [
    "In the one-weight view, try learning rates 0.5 (one step), 1 (bounces forever) and 1.05 (blows up).",
    "On the map's “Narrow valley”, compare Plain and Momentum at the same learning rate: count the steps.",
    "On “Two valleys”, click the left half of the map to start there instead. It finds the deeper valley.",
    "In the race, pick “Saddle point” and watch which methods pause in the middle.",
  ],
  python: gradientDescentPy,
};

export const gdGuideStepFor = (s: GdStep) => s.phase;

/** The one-weight view uses the same stages; "bounce" is a kind of stop. */
export const gd1dGuideStepFor = (s: Gd1dStep) => (s.phase === "bounce" ? "stop" : s.phase);

export const linearRegressionGuide: AlgorithmGuide = {
  title: "Linear Regression",
  whenToUseHeading: ML_HEADING,
  idea: [
    "Linear regression draws the straight line that best fits a cloud of points, so you can predict y from x. The line is y = w·x + b: w is the slope (how much y rises per unit of x) and b is where it crosses the y-axis.",
    "“Best” needs a number. For each point, measure the vertical gap between the point and the line, square it so misses above and below both count, and average them. That's the mean squared error (MSE), and a smaller one means a better line.",
    "To shrink the error we use gradient descent: work out whether nudging w and b up or down would lower the MSE, nudge them a little that way, and repeat. For a straight line there's also an exact formula, shown dashed, so you can see descent arrive at the same answer.",
  ],
  whenToUse: [
    "Predicting a number: price from size, sales from ad spend, time from distance.",
    "As a baseline before trying anything fancier: if a line already explains the data, a neural network won't help much.",
    "It's the smallest complete example of the training loop (predict, measure error, compute gradient, update) that every larger model repeats.",
  ],
  stages: [
    { id: "predict", title: "Guess a line", detail: "Start with w = 0 and b = 0, a flat line at zero. Every prediction is wrong, which is fine.", pseudo: "w, b = 0, 0" },
    { id: "errors", title: "Measure the misses", detail: "Training uses z = (x − mean(x)) / std(x), with prediction w·z + b. Square each prediction error and average. The displayed line is converted back to the original x units.", pseudo: "err = w*z + b - y;  mse = mean(err²)" },
    { id: "gradient", title: "Find which way to nudge", detail: "These gradients are for the standardised weight w and bias b. A positive derivative means decreasing that parameter lowers the loss locally.", pseudo: "dw = 2·mean(err·z);  db = 2·mean(err)" },
    { id: "update", title: "Nudge and repeat", detail: "Move w and b a learning-rate-sized step against their gradients. The line tilts and lifts into place.", pseudo: "w -= lr*dw;  b -= lr*db" },
    { id: "done", title: "Stop and compare with the exact answer", detail: "A small error change together with a small gradient indicates an approximately settled fit. The demo also stops at its step limit, which need not mean convergence.", pseudo: "if (small Δmse and small gradient) or step limit reached: stop" },
    { id: "diverged", title: "Or: it blew up", detail: "Too large a learning rate makes every step overshoot further. Lower it and try again.", pseudo: "mse → ∞  (lr too big)" },
  ],
  legend: [
    { tone: "current", label: "Current line" },
    { tone: "swap", label: "Errors (residuals)" },
    { tone: "idle", label: "Exact best fit (dashed)" },
  ],
  complexity: {
    time: "O(steps × n)",
    space: "O(n)",
    why: "Each step looks at every point once to compute the error and its gradient. The exact formula is O(n) for one feature too, but it only exists for models that are linear in their weights (which includes the polynomial curves on this page); gradient descent works for any model.",
  },
  pitfalls: [
    "Squaring makes outliers loud: one far-off point can drag the whole line towards it (see the outlier section).",
    "A line can only fit a line. If the points curve, the residuals show a pattern; add curved features (x², x³ …), but not too many, or it overfits.",
    "When training with gradient descent, scale x first, or the slope and intercept learn at very different speeds. This page does that behind the scenes. (scikit-learn's LinearRegression solves for the exact answer directly, so it doesn't need to.)",
    "A high R² on the training data isn't proof of a good model: a degree-15 curve gets a great training score and can still be wildly wrong on new points.",
  ],
  tryThis: [
    "Click the plot to add points and watch the fitted line move.",
    "Set the learning rate to 0.02 and count the steps, then try 0.5.",
    "Try 1.05: the error explodes, because each step overshoots by more than the last.",
    "Add the outlier and compare the two lines, then try degree 15 on the curve section with a few different samples.",
  ],
  python: linearRegressionPy,
};

export const lrGuideStepFor = (s: LrStep) => s.phase;

export const kMeansGuide: AlgorithmGuide = {
  title: "K-Means Clustering",
  whenToUseHeading: ML_HEADING,
  idea: [
    "K-means splits unlabelled points into k groups, where k is a number you pick. Nobody tells it what the groups are: it finds points that sit close together.",
    "It alternates two simple moves. Assign: every point joins the centre nearest to it. Update: every centre moves to the average position of its points. Then assign again, because some points are now closer to a different centre.",
    "Assigning to the nearest centre and moving to each cluster's mean do not increase the total squared distance. Repeat until assignments stop changing, or stop at the round limit. The starting centres affect the result; k-means++ favours centres far from those already chosen.",
  ],
  whenToUse: [
    "Customer segments, grouping similar documents, compressing an image's colours to a palette of k.",
    "As a quick first look at unlabelled data before deciding how to model it.",
    "When the groups are roughly round and similar in size. For long, curved or nested shapes, use something else (DBSCAN, spectral clustering).",
  ],
  stages: [
    { id: "init", title: "Place k centres", detail: "Random points, or k-means++, which picks each new centre far from the ones already placed.", pseudo: "centres = init(points, k)" },
    { id: "assign", title: "Each point joins its nearest centre", detail: "Measure the distance to every centre and colour the point by the closest one.", pseudo: "label[p] = argmin dist(p, centre)" },
    { id: "update", title: "Move centres to the middle", detail: "Each centre jumps to the mean of the points assigned to it. The arrows show how far it moved.", pseudo: "centre[c] = mean(points in c)" },
    { id: "converged", title: "Stop when nothing changes", detail: "If no point switches cluster, the centres won't move again, so we're done.", pseudo: "if labels unchanged: stop" },
    { id: "stopped", title: "Or stop at the round limit", detail: "Reaching the maximum number of rounds is a budget limit, not proof that the assignments have settled.", pseudo: "if round limit reached: stop" },
  ],
  legend: [
    { tone: "current", label: "Centre" },
    { tone: "visited", label: "Points, coloured by cluster" },
    { tone: "compare", label: "How far a centre moved" },
  ],
  complexity: {
    time: "O(rounds × n × k)",
    space: "O(n + k)",
    why: "Each assign step compares every point with every centre. It usually settles within a handful of rounds.",
  },
  pitfalls: [
    "You have to choose k. Plot inertia for k = 1, 2, 3… and look for the “elbow” where adding clusters stops helping much.",
    "Bad starting centres give bad clusters: two centres in one blob, none in another. Re-run with a new seed, or use k-means++.",
    "It uses straight-line distance, so features need similar scales, and it can't find non-round shapes.",
  ],
  tryThis: [
    "Set k to 2 or 5 on three obvious groups and see what it does.",
    "Switch to Random start and press “New start” a few times: some runs split a group in two.",
    "Click the plot to add points between two groups and watch them get pulled to one side.",
  ],
  python: kMeansPy,
};

export const kMeansGuideStepFor = (s: KMeansStep) => s.phase;

export const attentionGuide: AlgorithmGuide = {
  title: "Self-Attention",
  whenToUseHeading: ML_HEADING,
  idea: [
    "In “The cat sat on the mat because it was tired”, you know “it” means the cat. A language model has to work that out too. Self-attention is how each word looks at the other words and pulls in the ones that matter for its meaning.",
    "Every word makes three vectors from its embedding. A query: what am I looking for? A key: what can I be found by? A value: what do I pass on if chosen? A word compares its query with every key; a good match gives a high score.",
    "Softmax turns the scores into shares that add up to 100%, and the word's new meaning is the values blended by those shares. Transformers (GPT, Claude, BERT) stack many of these layers, each with several attention “heads” running side by side. The recipe comes from “Attention Is All You Need” (Vaswani et al., NIPS 2017): Attention(Q, K, V) = softmax(QKᵀ / √d_k) V.",
    "The numbers on this page are a toy: each word has five named features and the query matrix is set by hand, so you can follow the arithmetic. A real model learns hundreds of unnamed dimensions, but the computation is the same.",
  ],
  whenToUse: [
    "Inside every transformer: language models, translation, and vision transformers that treat image patches like words.",
    "Interview classics: “what are Q, K and V?”, “why divide by √d?”, “why is attention O(n²)?”.",
    "Attention maps (the grid here) are a common, if rough, way to peek at what a model connects.",
  ],
  stages: [
    { id: "embed", title: "Start from each word's embedding", detail: "A vector of numbers standing for the word. Here its five features are named so you can read them.", pseudo: "e = embedding[word]" },
    { id: "query", title: "Make the query", detail: "Multiply the embedding by Wq to get what this word is looking for. “it” looks for a thing, ideally an animal, not a person.", pseudo: "q = e · Wq" },
    { id: "keys", title: "Every word offers a key", detail: "Keys describe what each word can be found by. In this toy, Wk is the identity, so a key is just the word's features.", pseudo: "k_j = e_j · Wk" },
    { id: "scores", title: "Score every word", detail: "The dot product of the query with each key. It's large when they point the same way.", pseudo: "s_j = q · k_j" },
    { id: "scale", title: "Scale down by √d", detail: "Long vectors give big dot products, which would make softmax pick one word and ignore the rest. Dividing by √d keeps scores in a sensible range.", pseudo: "s_j = s_j / √d" },
    { id: "softmax", title: "Turn scores into shares", detail: "Softmax makes every score positive and the shares add up to 1. These are the attention weights.", pseudo: "a = softmax(s)" },
    { id: "blend", title: "Blend the values", detail: "The word's new vector is the values mixed by the weights. “it” now carries “animal” from “cat”.", pseudo: "out = Σ a_j · v_j" },
  ],
  legend: [
    { tone: "current", label: "The word doing the looking" },
    { tone: "found", label: "Attention weight (brighter is more)" },
    { tone: "visited", label: "Query" },
    { tone: "pointer", label: "Keys" },
  ],
  complexity: {
    time: "O(n² · d)",
    space: "O(n²)",
    why: "Every word scores every other word, so doubling the text length quadruples the work. That's why long context windows are expensive.",
  },
  pitfalls: [
    "Attention weights show where a word looked, not why the model made its final prediction. Treat attention maps as hints.",
    "Forgetting the √d_k scaling: with long keys the scores spread out by about √d_k, softmax piles nearly all the weight on one word, and its gradient shrinks towards zero (measured on this page).",
    "Decoders (GPT-style models) must mask future words by setting their scores to −∞ before softmax; forgetting it lets the model cheat by reading the answer.",
    "Unmasked self-attention alone is permutation-equivariant: reordering the inputs reorders the outputs. Models supply position information, for example with positional embeddings or rotations of queries and keys; a causal mask also introduces order constraints.",
  ],
  tryThis: [
    "Click “it” in each sentence: in the first it picks “cat” over “mat”, in the second “book” over “Maya”.",
    "Click a verb like “sat”: it looks for whoever is doing it.",
    "Click “the”: in this toy, small words have no features, so they spread attention evenly.",
    "In “Why divide by √d_k?”, pick d_k = 512 and compare the two bar charts.",
    "In “Masking”, switch the mask on and off and watch the top-right triangle.",
  ],
  python: selfAttentionPy,
};

export const attentionGuideStepFor = (s: AttentionStep) => s.phase;

export const samplingGuide: AlgorithmGuide = {
  title: "Next-Token Sampling",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A language model writes one token (roughly, one word or word-piece) at a time. For each step it gives every token in its vocabulary a score, called a logit. It doesn't “know” the next word: it has a ranking of how likely each one is.",
    "Softmax turns the scores into probabilities. Temperature reshapes them first: below 1 the favourite gets even more likely (focused, repetitive), above 1 the long tail gets a bigger share (varied, sometimes odd).",
    "Top-k and top-p remove low-probability choices, but cannot guarantee correct or sensible text. Here top-k is applied first, its survivors are rescaled to 100%, and top-p keeps the smallest highest-probability set reaching p of that distribution. Sampling uses the rescaled final survivors.",
    "The candidate words and their scores here are written by hand for each prompt. Real models score a much larger vocabulary. This demo uses a common temperature → top-k → top-p pipeline; available settings and their ordering vary between decoders.",
  ],
  whenToUse: [
    "Sampling settings such as temperature, top_k and top_p in LLM APIs and chat playgrounds; support varies by model and provider.",
    "Low temperature (0–0.3) for code and facts; around 0.7–1 for writing; higher only for brainstorming.",
    "Interview questions: “why does the same prompt give different answers?”, “what does temperature 0 do?”, “top-k vs top-p?”.",
  ],
  stages: [
    { id: "logits", title: "Score every candidate", detail: "The model's final layer outputs one raw score per token.", pseudo: "logits = model(prompt)" },
    { id: "temperature", title: "Apply temperature", detail: "Divide every score by T. Small T stretches the gaps, large T squeezes them.", pseudo: "logits = logits / T" },
    { id: "softmax", title: "Softmax to probabilities", detail: "Exponentiate and normalise, so every probability is positive and they add up to 1.", pseudo: "p = exp(logits) / Σ exp(logits)" },
    { id: "topk", title: "Top-k: keep the k likeliest", detail: "Drop everything below the k-th word, then rescale the survivors to sum to 1 before top-p. Off by default.", pseudo: "p = renormalise(top k of p)" },
    { id: "topp", title: "Top-p: keep until the total reaches p", detail: "Among the top-k survivors, take words from most to least likely until their rescaled probabilities reach p. Also called nucleus sampling.", pseudo: "keep = smallest surviving set with Σp ≥ P" },
    { id: "renormalise", title: "Rescale what's left", detail: "Divide the surviving probabilities by their total so they add up to 1 again.", pseudo: "p = p[keep] / Σ p[keep]" },
    { id: "sample", title: "Roll the dice", detail: "Pick one word at random, weighted by its probability. Then append it to the text and do it all again for the next word.", pseudo: "next = random.choice(p)" },
  ],
  legend: [
    { tone: "current", label: "Probability" },
    { tone: "idle", label: "Filtered out" },
    { tone: "found", label: "Picked word" },
  ],
  complexity: {
    time: "O(V log V)",
    space: "O(V)",
    why: "V is the vocabulary size. Softmax is O(V); top-k and top-p need the probabilities in order, which is a sort (or a partial sort for top-k).",
  },
  pitfalls: [
    "Temperature 0 cannot be used in logits/T. Some APIs use it to request greedy decoding; others require a positive temperature or a separate greedy setting. This demo uses positive temperatures.",
    "Greedy decoding tends to loop and repeat itself in longer text. A little randomness usually reads better.",
    "Top-p adapts: when the model is confident it keeps one or two words, when it's unsure it keeps many. Top-k always keeps k, even when only one makes sense.",
  ],
  tryThis: [
    "On “The capital of France is”, drag temperature to 2: watch “Berlin” become possible, then set top-p to 0.9 to rule it out again.",
    "On the story prompt, set temperature to 0.2 and press “Sample 20×”: nearly always the same word.",
    "Set top-k to 1: that's greedy decoding.",
  ],
  python: samplingPy,
};

export const samplingGuideStepFor = (s: SamplingStep) => s.phase;

export const decodingGuide: AlgorithmGuide = {
  title: "Decoding: Greedy vs Beam Search",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A language model only ever scores the next token. To write a whole sentence it has to choose one token, append it, and ask again. Decoding is the rule for choosing, and the sentence it produces is one path through a tree of possibilities.",
    "A path's probability is the product of its steps' probabilities. Greedy search takes the likeliest next token every time, so it can walk past a sentence that starts with a weaker word but turns out likelier overall.",
    "Beam search keeps the k best partial sentences (the beam width) instead of one. At each step it extends every one of them by every next token, then keeps the best k. Width 1 is greedy; a width big enough to keep everything is an exhaustive search.",
    "Products of probabilities only shrink, so the raw score favours short sentences. Length normalisation divides the log-probability by length^α to compare sentences of different lengths fairly. The weather model here is written by hand; real models score their whole vocabulary at every step.",
  ],
  whenToUse: [
    "Beam search: tasks with one right-ish answer, such as translation, speech recognition and some summarisers. Widths of about 4 to 10 are common.",
    "Greedy (or temperature 0 where an API offers it): short, factual or code outputs where you want the same answer every time.",
    "Sampling (temperature, top-k, top-p): chat and open-ended writing, where beam search tends to give bland, repetitive text.",
    "Interview questions: “greedy vs beam search?”, “why use log-probabilities?”, “why does beam search prefer short outputs?”, “what is a repetition penalty?”.",
  ],
  stages: [
    { id: "start", title: "Start from the prompt", detail: "The beam holds one empty path with probability 1 (log-probability 0).", pseudo: "beam = [([], 0.0)]" },
    { id: "expand", title: "Extend every path", detail: "Ask the model for the next-token probabilities after each unfinished path and add one candidate per token. Its score is the parent's log-probability plus log p. Finished paths stay in as they are.", pseudo: "cands = [(w + [t], lp + log p) for each path, each t]" },
    { id: "prune", title: "Keep the best k", detail: "Sort the candidates by score (log-probability ÷ length^α) and keep the top k. Everything else is gone for good, even if it would have led somewhere better.", pseudo: "beam = sorted(cands, key=score)[:k]" },
    { id: "done", title: "Return the best finished sentence", detail: "When every path in the beam has ended (a full stop or the length limit), the highest-scoring one is the answer.", pseudo: "return max(beam, key=score)" },
  ],
  legend: [
    { tone: "current", label: "In the beam" },
    { tone: "compare", label: "Candidate being scored" },
    { tone: "idle", label: "Pruned" },
    { tone: "found", label: "Answer" },
    { tone: "visited", label: "Best of all sentences" },
  ],
  complexity: {
    time: "O(L × k × V log(kV))",
    space: "O(k × L)",
    why: "L is the output length, k the beam width and V the vocabulary size. Each step runs the model on k paths and ranks k × V candidates. The model calls dominate in practice: beam search costs about k times as much as greedy.",
  },
  pitfalls: [
    "Beam search is not exhaustive: a path pruned early is never revisited, even if it was the start of the best sentence.",
    "Wider is not always better. With a very wide beam, translation models often return shorter, worse outputs, and open-ended text gets blander.",
    "Multiply many probabilities and the number underflows to 0. Always add log-probabilities instead.",
    "Without length normalisation, beam search tends to stop early: every extra token multiplies the score by something below 1.",
    "A too-strong repetition penalty also punishes words that should repeat, such as “the”, names and code keywords.",
  ],
  tryThis: [
    "Width 1 (greedy) picks “very nice.”. Raise the width to 2 and watch “sunny” win the second step.",
    "Width 3 with length normalisation off finds “cold.”: the likeliest sentence, and the shortest. Turn normalisation on and it switches.",
    "In the repetition demo, start at penalty 1.0 and raise it slowly until the loop breaks.",
  ],
  python: decodingPy,
};

export const decodingGuideStepFor = (s: DecodeStep) => s.phase;

export const neuralNetworkGuide: AlgorithmGuide = {
  title: "Neural Network",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A neuron takes some numbers, multiplies each by a weight, adds them up with a bias, and passes the total through an activation function (tanh by default here). On its own, one neuron can only draw a straight line between two classes.",
    "Put a layer of neurons in the middle and their outputs become new features that the output neuron combines. Each hidden neuron responds to one straight-line direction in the input; because the activation bends each response, the output can mix them into a curved boundary. That is how the network solves XOR and the circle.",
    "Training is a loop. Forward: push the data through and get predictions. Loss: score how wrong they are. Backward (backpropagation): use the chain rule to work out every weight's share of the blame. Update: nudge every weight against its blame. A few hundred repeats later, the shaded background shows what the network believes everywhere. The maths section below works through one full step with real numbers.",
  ],
  whenToUse: [
    "Images, speech, text: anywhere the useful features are too complex to design by hand. Large language models are this, scaled up enormously.",
    "On small tabular data, simpler models (trees, logistic regression) are often just as good and easier to explain.",
    "Interview staples: “explain backprop”, “why do we need non-linear activations?”, “what is a vanishing gradient?”.",
  ],
  stages: [
    { id: "forward", title: "Forward pass", detail: "Each hidden neuron computes its weighted sum z = w₁x + w₂y + b and applies the activation; the output neuron combines them and the sigmoid turns that into a probability.", pseudo: "h = act(W1·x + b1);  p = σ(W2·h + b2)" },
    { id: "loss", title: "Measure the loss", detail: "Cross-entropy: −log of the probability given to the right answer. Confident mistakes cost the most.", pseudo: "L = −mean(y·log p + (1−y)·log(1−p))" },
    { id: "backward", title: "Backward pass (backprop)", detail: "Start from the output error, p − y, and pass it back through each weight and each activation's slope with the chain rule.", pseudo: "dW2 = (p−y)·h;  dW1 = (p−y)·W2·act′(z)·x" },
    { id: "update", title: "Update every weight", detail: "Subtract learning rate × gradient from each weight. That's one training step.", pseudo: "W -= lr * dW" },
    { id: "train", title: "Repeat", detail: "Forward, loss, backward, update, over and over. Watch the boundary bend and the loss fall.", pseudo: "for epoch in range(N): ..." },
    { id: "done", title: "Trained", detail: "The background shading is the network's prediction at every spot, including places it never saw a point.", pseudo: "predict(x) = p ≥ 0.5" },
  ],
  legend: [
    { tone: "current", label: "Class A (teal)" },
    { tone: "visited", label: "Class B (violet)" },
    { tone: "compare", label: "Gradient (blame)" },
    { tone: "swap", label: "Negative weight" },
  ],
  complexity: {
    time: "O(epochs × n × weights)",
    space: "O(weights)",
    why: "Every training step runs every point forward and backward through every weight. The backward pass costs roughly twice as much as the forward pass, so one training step is about three forward passes' worth of work.",
  },
  pitfalls: [
    "Without a non-linear activation, stacking layers gains nothing: two linear layers merge into one, so the boundary stays a straight line.",
    "One hidden neuron isn't enough for XOR with any activation offered here (tanh, ReLU, Leaky ReLU and sigmoid only ever go up): the output then depends on a single straight-line direction, so its boundary is still a line. Try it with 1 neuron, then 2.",
    "Sigmoid in the hidden layer learns slowly: its slope is at most 0.25, so the blame shrinks on the way back. ReLU can “die”: a neuron stuck with negative input gets a slope of 0 and stops learning.",
    "Too few neurons can't draw the shape; too many, trained too long on too little data, memorise the noise (overfitting).",
    "A learning rate that's too high makes the loss bounce or explode; too low and nothing seems to happen.",
  ],
  tryThis: [
    "Pick XOR with 1 hidden neuron, then 2, then 4.",
    "Try the spiral with 8 neurons: it's much harder, and may still miss some points.",
    "Switch the activation to Sigmoid on the circle and compare the loss curve with Tanh and ReLU.",
    "Drop the learning rate to 0.1 and compare the loss curve with the default.",
  ],
  python: tinyMlpPy,
};

export const mlpGuideStepFor = (s: MlpStep) => s.phase;

export const decisionTreeGuide: AlgorithmGuide = {
  title: "Decision Tree",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A decision tree is a game of 20 questions. Each question looks at one feature and asks yes or no, such as “Is the weight 150 g or less?”. Each answer sends you down a branch to the next question, until you reach a leaf that gives the answer.",
    "To grow one, the computer tries every possible question at every possible cut-off and keeps the one that sorts the points best: each side should be as close as possible to a single class. It measures “mixed-up-ness” with Gini impurity or entropy. Then it does the same again inside each side.",
    "Every question cuts straight across one feature, so on a plot the tree carves the space into rectangles. That makes trees easy to read and explain, but it also means they can keep cutting until every training point has its own box, which is memorising rather than learning.",
  ],
  whenToUse: [
    "When you need to explain a decision: loan approvals, medical triage, any rule a person must be able to follow.",
    "Mixed, messy tabular data: trees need little preparation (no scaling).",
    "As the building block of random forests and boosted trees, which are among the strongest models for tabular data.",
  ],
  stages: [
    { id: "start", title: "Start with every point in one group", detail: "The root holds all the training data. Measure how mixed it is.", pseudo: "node = all points" },
    { id: "consider", title: "Try every question, keep the best", detail: "For each feature and each cut-off between neighbouring values, score the two sides by their size-weighted impurity. The lowest score wins.", pseudo: "best = min over (feature, t) of weighted impurity" },
    { id: "split", title: "Split into yes and no", detail: "Points that answer yes go left, the rest go right. Each side becomes a new, smaller group.", pseudo: "left = x[f] ≤ t;  right = x[f] > t" },
    { id: "leaf", title: "Or stop: make a leaf", detail: "Stop when the group is pure, the depth limit is hit, or no question helps. The leaf predicts its most common class.", pseudo: "leaf.predict = majority class" },
    { id: "done", title: "Repeat inside every branch", detail: "The same steps run inside each side until every branch ends in a leaf. Then a new point just answers the questions from the top.", pseudo: "grow(left); grow(right)" },
  ],
  legend: [
    { tone: "current", label: "Class: teal" },
    { tone: "visited", label: "Class: violet" },
    { tone: "compare", label: "The question being tried" },
  ],
  complexity: {
    time: "about O(features × n log n) per level",
    space: "O(nodes)",
    why: "Each level sorts the points on every feature to try every cut-off. Asking a new point is fast: one question per level, so roughly log(n) questions for a balanced tree.",
  },
  pitfalls: [
    "Overfitting: with no limit, a tree keeps splitting until it gets every training point right, noise included. Limit the depth, require a minimum number of points per leaf, or prune.",
    "Small changes in the data can produce a completely different tree, because one different first question changes everything below it.",
    "Each question looks at one feature, so diagonal borders become staircases, and XOR-like patterns are hard because no single first question helps.",
  ],
  tryThis: [
    "On “Noisy”, raise the depth and watch training accuracy reach 100% while accuracy on new points drops.",
    "On “Diagonal”, see the staircase a tree has to build.",
    "On “Checkerboard”, look at how small the first question's gain is.",
    "Click anywhere on the plot to send a new point down the tree.",
  ],
  python: decisionTreePy,
};

export const decisionTreeGuideStepFor = (s: TreeStep) => s.phase;

export const naiveBayesGuide: AlgorithmGuide = {
  title: "Naive Bayes",
  whenToUseHeading: ML_HEADING,
  idea: [
    "Naive Bayes guesses a class by weighing evidence. For an email it asks: how common is spam in general, and how much more often does each of these words show up in spam than in normal email? Each word nudges the guess one way or the other.",
    "Those word chances come straight from counting the training data: “free” appeared 4 times among the 26 spam words, so it's common in spam. Smoothing adds a pretend count of 1 to every word, so a word that never appeared in one class doesn't make that class impossible.",
    "It's called naive because it treats every word as separate evidence, as if “free” and “money” had nothing to do with each other. That's clearly not true, yet the method still sorts emails surprisingly well, which is why it became a classic method for spam filtering.",
  ],
  whenToUse: [
    "Text: spam filters, sorting support tickets, sentiment, language detection.",
    "When you have little training data, or need something fast to train and explain.",
    "As a quick baseline to beat before trying heavier models.",
  ],
  stages: [
    { id: "prior", title: "Start from the prior", detail: "Before reading anything, the guess is just how common each class was in training.", pseudo: "score[c] = log P(c)" },
    { id: "word", title: "Add each word's evidence", detail: "Look up how likely the word is in each class (counted from training, plus smoothing) and multiply it in, or add its log.", pseudo: "score[c] += log P(word | c)" },
    { id: "skip", title: "Skip words it never saw", detail: "A word that never appeared in training carries no evidence either way, so it's ignored.", pseudo: "if word not in vocab: continue" },
    { id: "normalise", title: "Turn scores into chances", detail: "Divide each score by the total so the two add up to 100%. Both classes share the same divisor, P(email), so it never changes the winner.", pseudo: "P(c | email) = score[c] / Σ score" },
    { id: "decide", title: "Pick the bigger one", detail: "The class with the higher chance wins.", pseudo: "predict = argmax_c score[c]" },
  ],
  legend: [
    { tone: "swap", label: "Pushes towards spam" },
    { tone: "current", label: "Pushes towards not spam" },
    { tone: "idle", label: "Ignored (never seen)" },
  ],
  complexity: {
    time: "O(words) to classify",
    space: "O(classes × vocabulary)",
    why: "Training is a single pass of counting. Classifying an email is one table look-up per word per class.",
  },
  pitfalls: [
    "Forgetting smoothing: one word that never appeared in a class sets that class's chance to exactly 0, whatever the other words say.",
    "Multiplying many small probabilities underflows to 0 on a computer. Add logs instead.",
    "Don't trust the percentages: scikit-learn calls Naive Bayes “a decent classifier” but “a bad estimator” of probabilities. Because repeated or related words are counted as separate evidence, it is often far more confident than it should be.",
  ],
  tryThis: [
    "Pick “free offer today meeting” and switch smoothing off: “meeting” never appears in spam, so spam becomes impossible.",
    "Type “free free free free” and watch the confidence shoot towards 100%.",
    "Type a word the filter has never seen and see it skipped.",
  ],
  python: naiveBayesPy,
};

export const naiveBayesGuideStepFor = (s: NbStep) => s.phase;

export const randomForestGuide: AlgorithmGuide = {
  title: "Random Forest",
  whenToUseHeading: ML_HEADING,
  idea: [
    "One decision tree is jumpy: change the data a little and you get a very different tree. A random forest grows many trees and averages their answers. Their individual mistakes point in different directions, so averaging cancels much of them out, like asking a crowd instead of one person.",
    "Averaging reduces variance most when the trees' errors are weakly correlated. Two tricks encourage diversity: bootstrap samples draw rows with replacement, and each split considers a random subset of features. About a third of the rows are left out of each bootstrap sample.",
    "The left-out rows are a free test. Each tree never saw about a third of the data, so you can check the forest on those rows (the out-of-bag estimate) without keeping a separate test set.",
  ],
  whenToUse: [
    "Tabular data (spreadsheets, databases) where you want strong accuracy with very little tuning.",
    "When one decision tree overfits or keeps changing with the data.",
    "As a strong baseline. Gradient boosting is the other top choice for tabular data; it needs more tuning.",
  ],
  stages: [
    { id: "one", title: "Grow one tree on a bootstrap sample", detail: "Draw n rows with replacement. Grow a full tree on them, looking at only a random subset of features at each question.", pseudo: "sample = random rows, with replacement" },
    { id: "add", title: "Add more trees, each different", detail: "Every new tree gets its own random sample and its own random questions. The forest's answer is the average of all their probabilities.", pseudo: "p(x) = mean over trees of tree.probs(x)" },
    { id: "done", title: "Predict with the average, check with out-of-bag", detail: "The class with the highest average probability wins. Each row can be tested by the trees that never saw it.", pseudo: "predict = argmax p(x)" },
  ],
  legend: [
    { tone: "current", label: "Class: teal" },
    { tone: "visited", label: "Class: violet" },
    { tone: "idle", label: "Left out of a tree's sample" },
  ],
  complexity: {
    time: "trees × (one tree's cost)",
    space: "trees × (one tree's size)",
    why: "Each tree is grown exactly like a decision tree, just on a resampled copy of the data, and the trees are independent, so they can be grown in parallel.",
  },
  pitfalls: [
    "Adding trees usually stabilises the forest, but validation accuracy can fluctuate and the forest can still overfit. Extra trees increase runtime and memory; choose depth and other settings using validation data.",
    "The individual trees can still overfit noise; the forest averages that away only partly. Limiting depth or leaf size can still help on very noisy data.",
    "It's much harder to read than a single tree: you can't follow 50 trees by hand. Feature importances help, but scikit-learn warns the default ones favour features with many distinct values.",
  ],
  tryThis: [
    "On “Noisy”, compare one tree with the forest on new points, then watch the forest boundary smooth out as trees are added.",
    "Compare the four sample trees with the forest. Their boundaries differ, and the average often generalises better, though it need not beat every individual tree.",
    "Check that the out-of-bag estimate lands close to the accuracy on new points.",
  ],
  python: randomForestPy,
};

/** Stage for the forest frames: the first tree, adding trees, the finished forest. */
export const randomForestGuideStepFor = (s: ForestStep) => (s.k === 1 ? "one" : s.done ? "done" : "add");

export const gradientBoostingGuide: AlgorithmGuide = {
  title: "Gradient Boosting",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A random forest grows many trees side by side and averages them. Boosting grows them one after another, and each new tree has one job: fix what the trees so far still get wrong.",
    "It starts with a very simple guess, the average. Then it measures the leftover errors (the residuals: true value minus prediction), fits a small tree to those errors, and adds a little of that tree to the model. Repeat, and the model creeps towards the data, one small correction at a time.",
    "“Gradient” comes from gradient descent: for squared error, the residual is exactly the downhill direction for each prediction, so each tree is a step downhill. The learning rate shrinks every step, which needs more trees but usually generalises better.",
  ],
  whenToUse: [
    "Tabular data (spreadsheets, databases): scikit-learn calls it “an excellent model” for exactly this. XGBoost, LightGBM, CatBoost and scikit-learn's HistGradientBoosting are the popular tools.",
    "Regression and classification alike; only the loss, and so the “residual” each tree fits, changes.",
    "When you can spend a little time tuning the learning rate, tree depth and number of trees.",
  ],
  stages: [
    { id: "start", title: "Start from the average", detail: "The first model predicts the mean of y everywhere.", pseudo: "F₀(x) = mean(y)" },
    { id: "residuals", title: "Measure what's still wrong", detail: "For every point, the residual is the true value minus the current prediction.", pseudo: "rᵢ = yᵢ − F(xᵢ)" },
    { id: "fit", title: "Fit a small tree to the residuals", detail: "Not to y: to the errors. The tree learns where the model is too low or too high.", pseudo: "h = small_tree(x, r)" },
    { id: "add", title: "Add a little of it", detail: "Move the model towards the fix, scaled down by the learning rate.", pseudo: "F ← F + lr · h" },
    { id: "done", title: "Stop at the right number of trees", detail: "Keep the number of trees where the error on new data was lowest; past that it starts fitting noise.", pseudo: "pick n_trees by validation error" },
  ],
  legend: [
    { tone: "current", label: "The model so far" },
    { tone: "swap", label: "Residuals (what's still wrong)" },
    { tone: "compare", label: "The new tree" },
  ],
  complexity: {
    time: "trees × (one small tree's cost)",
    space: "trees × (one small tree's size)",
    why: "Each tree is small, but they have to be grown one after another, because each depends on the errors left by all the ones before it.",
  },
  pitfalls: [
    "Too many trees overfit: training error keeps falling towards 0 while error on new data turns back up. Use a validation set (scikit-learn turns on early stopping by default for large datasets).",
    "A big learning rate with deep trees memorises the data within a few trees. Smaller steps with more trees usually do better.",
    "Unlike a random forest, the trees can't be grown in parallel, and the result is hard to read.",
  ],
  tryThis: [
    "Set the learning rate to 1 and depth to 4: watch it memorise the points within a few trees.",
    "With 0.1 and depth 2, find where the error on new points is lowest, then watch it creep up as more trees are added.",
    "Compare depth 1 (stumps) with depth 3 at the same learning rate.",
  ],
  python: gradientBoostingPy,
};

export const gradientBoostingGuideStepFor = (s: BoostStep) => s.phase;

export const evaluationMetricsGuide: AlgorithmGuide = {
  title: "Evaluation Metrics",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A classifier gives every example a score. A threshold turns the score into a decision, and comparing each decision with the truth sorts every example into one of four cells: caught (true positive), wrongly flagged (false positive), missed (false negative) or correctly left alone (true negative).",
    "Every metric is a ratio of those four counts. Precision asks how often a flag is right. Recall asks how many of the real positives were found. They pull against each other: raise the threshold and precision usually rises while recall falls.",
    "Accuracy counts every right answer, which sounds ideal but hides which mistakes are made, and it collapses when one class is rare. The ROC curve and its area (AUC) step back further: they judge how well the scores rank positives above negatives, across every threshold at once.",
  ],
  whenToUse: [
    "Choosing a threshold for any yes/no model: spam filters, fraud alerts, medical screening, content moderation.",
    "Comparing models: AUC for ranking quality, F1 when you need one number that respects both kinds of mistake.",
    "Interview favourites: “why is 99% accuracy bad here?”, “precision or recall for cancer screening?”, “what does an AUC of 0.5 mean?”.",
  ],
  stages: [
    { id: "threshold", title: "Pick a threshold", detail: "Every score at or above it becomes a positive prediction. Everything else is negative.", pseudo: "pred = score >= threshold" },
    { id: "judge", title: "Sort each example into a cell", detail: "Compare the prediction with the truth. Each example lands in exactly one of TP, FP, FN or TN.", pseudo: "cell[(pred, truth)] += 1" },
    { id: "precision", title: "Precision", detail: "Of everything predicted positive, the share that really was. False positives lower it.", pseudo: "precision = TP / (TP + FP)" },
    { id: "recall", title: "Recall", detail: "Of everything really positive, the share that was found. False negatives lower it.", pseudo: "recall = TP / (TP + FN)" },
    { id: "f1", title: "F1", detail: "The harmonic mean of the two, so it is only high when both are.", pseudo: "f1 = 2 * p * r / (p + r)" },
    { id: "accuracy", title: "Accuracy", detail: "Right answers over all answers. Useful when classes are balanced and both mistakes cost the same.", pseudo: "accuracy = (TP + TN) / n" },
  ],
  legend: [
    { tone: "found", label: "True positive (caught)" },
    { tone: "idle", label: "True negative (left alone)" },
    { tone: "compare", label: "False positive (false alarm)" },
    { tone: "swap", label: "False negative (missed)" },
  ],
  complexity: {
    time: "O(n) per threshold; O(n²) for the ROC curve as written",
    space: "O(n)",
    why: "Counting the cells is one pass. The Python here recounts at every distinct score, which keeps it short. Sorting the scores once and updating the counts as the threshold drops, as scikit-learn does, brings the ROC curve down to O(n log n).",
  },
  pitfalls: [
    "Reporting accuracy on imbalanced data: when 1% of cases are positive, “always negative” scores 99% and finds nothing.",
    "Forgetting that the 0.5 threshold is only a default. Choose it from what each mistake costs, on validation data, not the test set.",
    "Treating a missing precision as 0. With no positive predictions, precision has no value; scikit-learn warns and reports 0, which can mislead.",
    "Reading a high AUC as a good model at your threshold. AUC judges the ranking across all thresholds; you still have to pick one.",
  ],
  tryThis: [
    "Drag the threshold to 0.9: precision reaches 100% while recall collapses.",
    "Drag it to 0.1: recall reaches 100%, and false positives pile up.",
    "In the ROC section, switch to “Coin flip” and watch the curve fall onto the diagonal.",
    "In the accuracy trap, compare the two “models” and see which one you'd want testing you.",
  ],
  python: evaluationMetricsPy,
};

export const evaluationMetricsGuideStepFor = (s: MetricStep) => s.phase;

export const tokenizationGuide: AlgorithmGuide = {
  title: "Tokenization (BPE)",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A language model works on numbers, so text is first cut into tokens, and each token is replaced by its id in a fixed vocabulary. Letters would make text very long; whole words would need an enormous vocabulary and still meet unknown words. Subword tokens sit in between.",
    "Byte-pair encoding learns those subwords from data. Start from single characters, count every pair of neighbouring tokens across the training text, merge the most frequent pair into one new token, and repeat. Common words end up as single tokens; rare words split into familiar pieces.",
    "To tokenize new text, replay the merges: start from characters and apply the earliest-learned merge that fits, until none do. Real tokenizers (GPT-2 onwards) start from the 256 byte values instead of letters, so every possible string can be encoded and nothing is ever unknown.",
  ],
  whenToUse: [
    "Every large language model: prices, context windows and rate limits are all counted in tokens, not words.",
    "Explaining odd model behaviour: counting letters, spelling, arithmetic on long numbers, and text in under-represented languages.",
    "Interview favourites: “why BPE instead of words?”, “what happens to a word the tokenizer never saw?”, “why does the same sentence cost more tokens in another language?”.",
  ],
  stages: [
    { id: "start", title: "Start from characters", detail: "Every word becomes a list of single characters. The vocabulary is just the base alphabet.", pseudo: "words = {tuple(w): count}" },
    { id: "count", title: "Count neighbouring pairs", detail: "Across all words, weighted by how often each word occurs. The most frequent pair wins; ties are broken by a fixed rule.", pseudo: "best = argmax count(a, b)" },
    { id: "merge", title: "Merge the winner", detail: "Replace every occurrence of the pair with one new token and add it to the vocabulary. The text gets shorter.", pseudo: "tokens = merge(tokens, best)" },
    { id: "done", title: "Stop at the vocabulary size", detail: "After the chosen number of merges, or when no pairs are left. The ordered list of merges is the tokenizer.", pseudo: "return merges" },
  ],
  legend: [
    { tone: "idle", label: "Single letter" },
    { tone: "compare", label: "The pair being merged" },
    { tone: "current", label: "Learned tokens (each keeps its own colour)" },
  ],
  complexity: {
    time: "O(merges × corpus size) to train",
    space: "O(vocabulary + corpus)",
    why: "Each round recounts every pair in the corpus and rewrites the words. Production trainers update the counts incrementally instead of recounting, which is much faster on real corpora.",
  },
  pitfalls: [
    "Assuming the model sees letters: it sees tokens, which is why “how many r's are in strawberry?” has tripped up models whose tokens hide the letters.",
    "Counting cost in words: as a rough rule of thumb, OpenAI suggests one token is about 4 characters of English, and other languages often need more tokens for the same meaning.",
    "Forgetting that “Cat”, “cat” and “ cat” (with a leading space) are usually different tokens in real tokenizers.",
    "Training and using different tokenizers: the ids only mean something with the exact vocabulary and merges the model was trained with.",
  ],
  tryThis: [
    "On the animals text, step until “cats” splits into “cat” + “s”, then push the merges past 13 and watch it become one token.",
    "Type a word the tokenizer never saw, like “weathers” or “gardens”, and see it built from learned pieces (“weather” + “s”).",
    "Type an accented word like “café” and see the [UNK] a letters-only tokenizer is forced to use.",
    "Raise the merges in the language comparison and see English shrink much faster than German.",
  ],
  python: bpeTokenizerPy,
};

export const tokenizationGuideStepFor = (s: BpeStep) => s.phase;

export const transformerGuide: AlgorithmGuide = {
  title: "The Transformer",
  whenToUseHeading: ML_HEADING,
  idea: [
    "“Attention Is All You Need” (Vaswani et al., 2017) replaced the recurrent networks used for translation with a model built from attention alone. Every word is processed at the same time, and attention lets any word draw on any other in a single step, which made training far more parallel.",
    "A layer has two sub-layers. Multi-head self-attention lets words exchange information, several times in parallel with different learned projections. A feed-forward network then processes each word on its own. Each sub-layer is wrapped in a residual connection and layer normalisation, so the layer only has to learn a change to its input.",
    "Attention ignores word order, so positional encodings are added to the embeddings first. The original model stacks 6 such layers in an encoder and 6 in a decoder; the decoder adds a causal mask and an attention step that reads the encoder's output.",
  ],
  whenToUse: [
    "The architecture behind today's language models: GPT-style models keep only the decoder (masked self-attention), BERT-style models keep only the encoder.",
    "Beyond text: Vision Transformers cut images into patches, and speech and protein models use the same layer.",
    "Interview favourites: “why divide by √d_k?”, “why multiple heads?”, “what are positional encodings for?”, “what does the causal mask do?”.",
  ],
  stages: [
    { id: "tokens", title: "Tokens in", detail: "The sentence arrives as token ids, one row per token from here on.", pseudo: "ids = tokenizer(text)" },
    { id: "embed", title: "Embed", detail: "Look up each token's vector and multiply by √d_model.", pseudo: "x = E[ids] * sqrt(d_model)" },
    { id: "position", title: "Add positions", detail: "Add a fixed sine/cosine pattern so the model can tell positions apart.", pseudo: "x = x + PE[:n]" },
    { id: "qkv", title: "Project Q, K, V", detail: "Each head multiplies x by its own three matrices.", pseudo: "Q, K, V = x Wq, x Wk, x Wv" },
    { id: "scores", title: "Score and mask", detail: "Every query against every key, divided by √d_k. A causal mask sets future positions to −∞.", pseudo: "S = Q Kᵀ / sqrt(d_k) + mask" },
    { id: "softmax", title: "Softmax", detail: "Each row becomes attention weights that add up to 1.", pseudo: "A = softmax(S)" },
    { id: "mix", title: "Mix the values", detail: "Each word's output is its weighted average of the value rows.", pseudo: "head = A V" },
    { id: "concat", title: "Concat heads, W_O", detail: "Heads side by side, then one projection back to d_model.", pseudo: "attn = concat(heads) Wo" },
    { id: "addnorm1", title: "Add & Norm", detail: "Residual connection, then layer normalisation on each row.", pseudo: "a = LayerNorm(x + attn)" },
    { id: "ffn", title: "Feed-forward", detail: "Widen, ReLU, shrink, on each word separately.", pseudo: "f = max(0, a W1 + b1) W2 + b2" },
    { id: "addnorm2", title: "Add & Norm", detail: "Same again. The output has the input's shape, so layers stack.", pseudo: "out = LayerNorm(a + f)" },
  ],
  legend: [
    { tone: "current", label: "Positive value" },
    { tone: "swap", label: "Negative value" },
    { tone: "visited", label: "Attention weight" },
    { tone: "compare", label: "Add & Norm / residual" },
  ],
  complexity: {
    time: "O(n² · d + n · d²) per layer",
    space: "O(n² + n · d)",
    why: "The attention scores compare every word with every other (n²), and the projections and feed-forward cost about n · d² for n words of width d. The n² term is why long contexts are expensive.",
  },
  pitfalls: [
    "Forgetting positional information: without it, self-attention treats a sentence as a bag of words.",
    "Masking with a large negative number that isn't large enough, or masking after the softmax: the weights then no longer add up to 1 over the visible words.",
    "Mixing up the original post-norm layout, LayerNorm(x + sublayer(x)), with the pre-norm layout most later models use, x + sublayer(LayerNorm(x)). Pre-norm is usually easier to train deep.",
    "Assuming the attention pattern is an explanation: the weights show where information was read from, not why the model decided something.",
  ],
  tryThis: [
    "Switch positional encoding off (and the causal mask too) and compare the two “the” rows: they become identical, because nothing tells them apart. With the mask on they still differ, since each sees a different set of earlier words.",
    "Switch the causal mask on and watch the top-right half of the score table turn to −∞.",
    "Compare head 1 and head 2 at the softmax step: same input, different learned projections, different attention patterns.",
    "In the architecture diagram, select encoder–decoder attention to see where translation actually happens.",
  ],
  python: transformerLayerPy,
};

export const transformerGuideStepFor = (s: LayerStep) => s.phase;

export const mixtureOfExpertsGuide: AlgorithmGuide = {
  title: "Mixture of Experts",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A bigger model usually answers better, but it also costs more work for every word. A mixture of experts breaks that link: the model holds many small networks, called experts, and uses only a few of them for each word.",
    "A small layer called the router decides. It scores every expert for the word, keeps the best few, and mixes their answers. The router and the experts are trained together, so nobody chooses what each expert is for.",
    "Left alone, the router soon has favourites: an expert that is picked more learns more, and is then picked even more. So training adds a small penalty for uneven work, or uses another way to push the router to share.",
  ],
  whenToUse: [
    "Large language models that must be big and still answer quickly, such as Mixtral 8x7B and DeepSeek-V3.",
    "When you have plenty of memory, but want less work for each word.",
    "Interview questions: “total or active parameters?”, “why do experts collapse?”, “what is a capacity factor?”, “does a mixture of experts save memory?”.",
  ],
  stages: [
    { id: "score", title: "Score the experts", detail: "The router multiplies the word's vector by one row of weights for each expert, which gives one score each.", pseudo: "scores = router @ x" },
    { id: "keep", title: "Keep the best k", detail: "Only the k highest-scoring experts will run. Mixtral uses 2, Switch Transformer uses 1.", pseudo: "best = top_k(scores, k)" },
    { id: "share", title: "Turn their scores into shares", detail: "Softmax over the chosen scores only, so the shares add up to 1.", pseudo: "share = softmax(scores[best])" },
    { id: "mix", title: "Run them and mix", detail: "Each chosen expert is an ordinary feed-forward network. The result is their answers, each times its share, added together.", pseudo: "out = sum(share[e] * expert[e](x) for e in best)" },
  ],
  legend: [
    { tone: "current", label: "Chosen expert" },
    { tone: "idle", label: "Does no work for this word" },
  ],
  complexity: {
    time: "O(N·d + k·d·h) for each word",
    space: "O(N·d·h)",
    why: "N is the number of experts, k how many are used, d the size of a word's vector and h the width inside an expert. Work grows with k, but memory grows with N, because every expert has to be loaded.",
  },
  pitfalls: [
    "It saves work, not memory. Mixtral uses about 13 billion numbers for each word, but all 47 billion must be loaded.",
    "Without a push to share the work, a few experts get almost everything and the rest are wasted. Too strong a push sends words to the wrong expert.",
    "When an expert is full, extra words can skip the experts in that layer. More room means fewer skipped words but more wasted work.",
    "“Expert” doesn't mean a subject. Studies found patterns closer to grammar than to topics such as biology or philosophy.",
    "Compare models by the numbers used for each word as well as the total. The total alone makes them look more expensive to run than they are.",
  ],
  tryThis: [
    "Train the tiny model, then press “New random start” and train again. See how often an expert is left with almost no work when there is no push.",
    "Spread the words very unevenly and raise the extra room to 2×. One word still goes around, and 17 places stay empty.",
    "Move the experts from 8 to 16. The model almost doubles, and the work for each word doesn't change.",
  ],
  python: mixtureOfExpertsPy,
};

export const mixtureOfExpertsGuideStepFor = (s: RouteStep) => s.phase;

export const kvCacheGuide: AlgorithmGuide = {
  title: "KV Cache",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A language model writes one word at a time, and for each word it looks back at everything so far. It does this with a key and a value for every earlier word.",
    "Those keys and values never change, because a word only ever looks back, never ahead. So instead of making them again for each new word, the model keeps them. That store is the KV cache.",
    "It trades memory for speed. The answers stay the same, but the cache grows with every word and every user, until it can take up more room than the model itself.",
  ],
  whenToUse: [
    "Almost every language model that writes text, from a laptop to a large service, uses one by default.",
    "Explaining a slow or expensive service: a long wait for the first word points to reading, and slow streaming points to writing.",
    "Interview questions: “why cache K and V but not Q?”, “how big is the cache?”, “what are prefill and decode?”, “what does grouped-query attention save?”.",
  ],
  stages: [
    { id: "make", title: "Make keys and values for the new words", detail: "First for the whole prompt at once, then for one word at a time.", pseudo: "k, v = x_new @ Wk, x_new @ Wv" },
    { id: "keep", title: "Add them to the cache", detail: "They go after the ones already there. Nothing older is touched.", pseudo: "K, V = append(K, k), append(V, v)" },
    { id: "attend", title: "Look back with the newest query", detail: "Only the newest word asks. Its query is compared with every key, and the values are mixed by the scores.", pseudo: "out = softmax(q @ K.T / sqrt(d)) @ V" },
    { id: "write", title: "Write the next word", detail: "The result picks the next word, which goes in as the only new one in the next round.", pseudo: "x_new = embed(pick(out))" },
  ],
  legend: [
    { tone: "compare", label: "Made for the first time" },
    { tone: "swap", label: "Made again, for nothing" },
    { tone: "current", label: "From the cache" },
  ],
  complexity: {
    time: "O(n·d) attention for each new word, not O(n²·d)",
    space: "O(layers · n · kv_heads · head_dim) for each user",
    why: "n is the number of words so far. The newest word still has to look at all of them, so writing slowly gets slower as the text grows, even with a cache.",
  },
  pitfalls: [
    "Queries aren't kept. Only the newest word asks a question, and its query is never needed again.",
    "Don't expect the speed-up to match the work saved. A graphics card repeats work in parallel, so real gains depend on the model, the card and the length.",
    "Plan memory for the longest chats, not the average one. One user with a 128,000-word context can need more room than the model.",
    "The cache belongs to one exact text. Change a word near the start, and everything after it has to be made again.",
    "It's for writing, not for training, where the whole text is read in one go.",
  ],
  tryThis: [
    "Write the reply with the cache off, then on. Compare the keys made, 26 and 8, and check that attention's result is the same.",
    "Pick Llama 3.1 8B with 131,072 words kept. One person's cache is bigger than the whole model.",
    "In the last demo, move the date to the start of the prompt and see everything lost.",
  ],
  python: kvCachePy,
};

export const kvCacheGuideStepFor = (s: GenStep) => s.phase;

export const quantizationGuide: AlgorithmGuide = {
  title: "Quantization",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A trained model is billions of numbers, usually stored in 16 bits each. Quantization stores each one as the nearest of a few fixed steps, so it needs only 8 or 4 bits.",
    "Numbers are rounded in small blocks. Each block keeps its own scale, so one very big number can't spoil the rest of the model.",
    "The model gets much smaller, and often writes faster. Down to about 4 bits it answers almost as well. Below that, quality drops quickly.",
  ],
  whenToUse: [
    "Running a model on a laptop, or on a graphics card that's too small for the full version.",
    "Serving a model more cheaply, or leaving more memory for the KV cache.",
    "Interview questions: “how big is a 7B model in 4 bits?”, “why use a scale for each block?”, “what do GPTQ and AWQ do?”, “when would you not quantize?”.",
  ],
  stages: [
    { id: "range", title: "Find the smallest and largest", detail: "Do this for each block of numbers, not for the whole model.", pseudo: "low, high = min(block), max(block)" },
    { id: "steps", title: "Lay out the steps", detail: "b bits give 2^b steps, evenly spaced between the two ends.", pseudo: "step = (high - low) / (2**b - 1)" },
    { id: "round", title: "Round to the nearest step", detail: "This is where information is lost, and it can't be got back.", pseudo: "code = round((x - low) / step)" },
    { id: "store", title: "Store the small numbers", detail: "Keep a code of b bits for each number, and low and step once for each block.", pseudo: "save(codes, low, step)" },
    { id: "restore", title: "Turn them back to use them", detail: "The result is close to the original, off by half a step at most.", pseudo: "x = low + code * step" },
  ],
  legend: [
    { tone: "compare", label: "The exact number" },
    { tone: "current", label: "Its step, and what gets stored" },
    { tone: "swap", label: "The mistake" },
  ],
  complexity: {
    time: "O(n) for plain rounding",
    space: "b + 32 / B bits for each number",
    why: "n is how many numbers the model has, b is the bits for each, and B is the block size. Every block also stores two 16-bit numbers. GPTQ and AWQ take longer, because they also look at how the model behaves on example text.",
  },
  pitfalls: [
    "“4-bit” doesn't mean exactly 4. Q4_K_M uses about 4.9 bits for each number, once the scales and the better-kept parts are counted.",
    "Leave room for more than the file. The KV cache needs memory too, and it grows with every word.",
    "Don't judge by one average score. Check maths, your own language and your own task.",
    "Smaller isn't always faster. It depends on whether your hardware has quick ways to work with that format.",
    "Shrink the original, not a file that's already been shrunk. The mistakes pile up.",
  ],
  tryThis: [
    "Squeeze the network to 3 bits with one scale for each layer. Then switch to one for every 8 weights, and watch the border recover.",
    "Set the odd one out to 3.0, then cut the row into blocks of 8.",
    "Find the largest model that still gets Q4_K_M or better in your own computer's memory.",
  ],
  python: quantizationPy,
};

export const quantizationGuideStepFor = (s: BlockStep) => s.phase;

export const loraGuide: AlgorithmGuide = {
  title: "Fine-Tuning & LoRA",
  whenToUseHeading: ML_HEADING,
  idea: [
    "Fine-tuning takes a finished model and trains it a little more on your own examples. Done the plain way, every number in the model can change. For a large model that takes an enormous amount of memory, and leaves you with a second full copy.",
    "LoRA freezes the model. Next to a big matrix W it adds two thin ones, B and A, and trains only those. Their product B × A has the same shape as W, so it can nudge every number in W while storing very few of its own.",
    "It works because the change a new task needs is often simple, even when the model is huge. And since W never changes, you can remove the adapter to get the old model back, or swap in another one.",
  ],
  whenToUse: [
    "Teaching a language model a style, a format or a narrow job, when a better prompt isn't enough.",
    "Serving many customers or jobs from one large model, each with its own small adapter. Image models such as Stable Diffusion use LoRA for styles in the same way.",
    "Interview questions: “why does B start at zero?”, “what does the rank control?”, “does LoRA slow the model down?”, “LoRA or RAG?”.",
  ],
  stages: [
    { id: "frozen", title: "Run the frozen matrix", detail: "The input goes through W as it always did. W is only read, so it needs no gradients.", pseudo: "base = W @ x" },
    { id: "down", title: "Squeeze with A", detail: "A turns the wide input into just r numbers, where r is the rank.", pseudo: "small = A @ x" },
    { id: "up", title: "Spread with B", detail: "B turns those r numbers back into a full-width correction.", pseudo: "change = B @ small" },
    { id: "add", title: "Scale and add", detail: "Add the correction to W's answer. Training sends its updates only to A and B.", pseudo: "out = base + (alpha / r) * change" },
  ],
  legend: [
    { tone: "idle", label: "Frozen" },
    { tone: "visited", label: "A: squeezes the input" },
    { tone: "current", label: "B: spreads it back out" },
    { tone: "found", label: "Output" },
  ],
  complexity: {
    time: "O(r·(d_in + d_out)) extra for each input",
    space: "O(r·(d_in + d_out)) to train, not O(d_in·d_out)",
    why: "B and A each have one side of length r. Once they are merged into W, the extra time is gone as well.",
  },
  pitfalls: [
    "LoRA cuts what you train, not what you load. The whole frozen model still has to fit in memory, which is the problem QLoRA tackles.",
    "Don't start both B and A at zero. Each one's gradient is multiplied by the other, so neither would ever move.",
    "Adapting only the attention layers often does worse than adapting all of them. Later studies recommend every layer.",
    "An adapter belongs to the exact model it was trained on. Plugged into another one, it means nothing.",
    "It isn't a good way to add facts that change. Use RAG for those.",
  ],
  tryThis: [
    "Fine-tune both at rank 1, then at rank 4. See how close LoRA gets to full fine-tuning each time.",
    "Plug in the new task's adapter, then choose None. The old score comes back exactly.",
    "Rebuild the change from 1, 2 and 3 patterns, and find where more patterns stop helping.",
  ],
  python: loraPy,
};

export const loraGuideStepFor = (s: LoraStep) => s.phase;

export const embeddingsGuide: AlgorithmGuide = {
  title: "Embeddings",
  whenToUseHeading: ML_HEADING,
  idea: [
    "An embedding is a list of numbers that stands for a word, a sentence, an image or anything else. A model keeps an embedding table with one row per token; looking up a token's id gives its vector, and everything the model does starts from there.",
    "Training arranges the vectors so that things used in similar ways end up pointing in similar directions. Closeness is usually measured with cosine similarity, which compares directions and ignores length.",
    "Because similar meanings sit close together, embeddings turn “find things like this” into geometry: embed the query, embed the candidates, and rank by similarity. That is how semantic search, recommendations, clustering and RAG retrieval work.",
  ],
  whenToUse: [
    "Search by meaning rather than exact words, and the retrieval step of RAG.",
    "Recommendations, deduplication, clustering and grouping similar items.",
    "Interview favourites: “what is an embedding?”, “cosine similarity vs dot product?”, “why do embeddings capture meaning?”, “how would you build semantic search?”.",
  ],
  stages: [
    { id: "lookup", title: "Look up the vector", detail: "Turn the word (or sentence) into its vector: a table row for a word, a model's output for a sentence.", pseudo: "q = E[word]" },
    { id: "compare", title: "Compare with every candidate", detail: "Cosine similarity: dot product divided by both lengths. 1 means the same direction, 0 unrelated.", pseudo: "s = q·v / (|q| |v|)" },
    { id: "rank", title: "Rank by similarity", detail: "Sort by score and keep the top few. Real systems use an approximate nearest-neighbour index to do this fast over millions of vectors.", pseudo: "top_k = sorted(s)[:k]" },
  ],
  legend: [
    { tone: "visited", label: "Royalty" },
    { tone: "pointer", label: "People" },
    { tone: "found", label: "Animals" },
    { tone: "compare", label: "Food" },
  ],
  complexity: {
    time: "O(n · d) for a brute-force search",
    space: "O(n · d)",
    why: "Comparing a query with n vectors of d numbers each costs n · d multiplications. Vector databases use approximate indexes (such as HNSW) to search millions of vectors without comparing every one.",
  },
  pitfalls: [
    "Comparing vectors from different models: each model has its own space, so the numbers only mean something next to vectors from the same model.",
    "Reading a high score as “answers the question”: similar topic is not the same as containing the answer.",
    "Trusting word arithmetic too far: king − man + woman ≈ queen is a famous example, but in real embeddings it works for some relationships much better than others.",
    "Embeddings learn from their training text, including its biases, which then show up in search and recommendations.",
  ],
  tryThis: [
    "Step through “dog”: watch “cat” and “puppy” score high and the food words score 0.",
    "In the cosine explorer, make one arrow twice as long: the cosine doesn't change.",
    "Try each analogy, then compare the result vector with the answer's row in the table.",
    "On the real map, pick “Related does not mean answered”: its closest passages are about the right topic but don't answer it.",
  ],
  python: embeddingsPy,
};

export const embeddingsGuideStepFor = (s: EmbedStep) => s.phase;

export const logisticRegressionGuide: AlgorithmGuide = {
  title: "Logistic Regression",
  whenToUseHeading: ML_HEADING,
  idea: [
    "Logistic regression answers yes-or-no questions with a probability. It computes the same weighted score as linear regression, z = w·x + b, then passes it through the sigmoid σ(z) = 1 / (1 + e^(−z)), which squashes any number into the range 0 to 1.",
    "The score z is the log-odds: each weight says how much one unit of that feature adds to the log of the odds, so e^w is how much it multiplies the odds by. Where z = 0 the probability is exactly 0.5, and those points form the decision boundary: a straight line, or a flat plane with more features.",
    "Training minimises the log-loss: −ln of the probability the model gave to what actually happened. Its gradient is simply the error (p − y) times the input, so gradient descent nudges the boundary toward the points it gets wrong.",
  ],
  whenToUse: [
    "Yes/no predictions where you want a probability: spam or not, will a customer churn, will someone click, is a transaction fraud.",
    "As the first model to try on any classification problem: fast, hard to overfit with few features, and its weights can be read and explained.",
    "Interview favourites: “why not use linear regression for classification?”, “why log-loss and not squared error?”, “what do the coefficients mean?”, “how is it related to a neural network?”.",
  ],
  stages: [
    { id: "init", title: "Start with zero weights", detail: "With every weight at 0, z = 0 everywhere and every prediction is 0.5. The log-loss is ln 2 ≈ 0.693.", pseudo: "w, b = 0, 0" },
    { id: "predict", title: "Predict a probability for each point", detail: "Weighted sum, then the sigmoid. Features are standardised first so gradient descent treats them evenly.", pseudo: "p = sigmoid(X @ w + b)" },
    { id: "gradient", title: "Compute the gradient", detail: "Average the error (p − y) times each feature. Points the model gets wrong contribute the most.", pseudo: "dw = mean((p - y) * x);  db = mean(p - y)" },
    { id: "update", title: "Step and repeat", detail: "Move the weights against the gradient. Each epoch tilts and shifts the boundary a little.", pseudo: "w -= lr * dw;  b -= lr * db" },
    { id: "done", title: "Stop when the loss levels off", detail: "On overlapping data the boundary settles. On perfectly separable data the weights keep growing: add regularisation to stop that.", pseudo: "until loss stops falling" },
  ],
  legend: [
    { tone: "current", label: "Class 1" },
    { tone: "compare", label: "Class 0" },
    { tone: "swap", label: "Misclassified" },
  ],
  complexity: {
    time: "O(epochs × n × d)",
    space: "O(n × d)",
    why: "Every epoch computes one score per point (d multiplications each) and the same again for the gradient. Predicting a new point costs just O(d). Libraries usually use faster second-order solvers (such as L-BFGS or Newton's method) instead of plain gradient descent.",
  },
  pitfalls: [
    "It's a classifier, despite the name. “Regression” refers to the score it fits, the log-odds.",
    "The boundary is straight. If the classes curl around each other, add features (x², x·y, …) or use a model that can bend, such as a tree or a neural network.",
    "On perfectly separable data the weights grow without limit and the probabilities become overconfident. Regularisation (an L2 penalty, the default in scikit-learn) fixes it.",
    "0.5 is only the default threshold. When one mistake costs more than the other, pick the threshold from precision and recall instead.",
    "Unscaled features make gradient descent slow and make weights hard to compare. Standardise them first.",
  ],
  tryThis: [
    "Add the keen students to the first plot: the straight line flattens and misclassifies two students, the sigmoid barely moves.",
    "Fit the sigmoid by hand with the sliders, then press “Best fit” and compare the losses.",
    "In the loss chart, drag p toward 0 and watch log-loss shoot up while squared error stops at 1.",
    "Train on the ring with a straight line, then switch on x² + y² and train again.",
    "Train on the separable data and watch the loss keep falling after every point is already right.",
  ],
  python: logisticRegressionPy,
};

export const logisticRegressionGuideStepFor = (s: LogisticStep) => s.phase;

export const overfittingGuide: AlgorithmGuide = {
  title: "Overfitting & Regularisation",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A model overfits when it learns the noise in its training data instead of the pattern behind it. Its training error looks excellent and its error on new data is poor. Underfitting is the opposite: the model is too simple to capture the pattern, so both errors are high.",
    "Training error always falls as a model gets more flexible, so it can't tell you when to stop. Hold out data the model never trains on (a validation set, or k-fold cross-validation) and choose the model whose validation error is lowest. Keep a separate test set for the final, honest score.",
    "The cures: more data; a simpler model; regularisation, which adds a penalty on weight size to the loss (L2 shrinks every weight, L1 sets many to zero); and, for neural networks, early stopping, dropout and data augmentation.",
  ],
  whenToUse: [
    "Whenever you train any model: check training against validation error to tell underfitting (both high) from overfitting (a big gap).",
    "Choosing settings such as polynomial degree, tree depth or the regularisation strength λ, by cross-validation.",
    "Interview favourites: “what is the bias–variance trade-off?”, “how do you detect overfitting?”, “L1 vs L2?”, “why do we need a test set as well as a validation set?”.",
  ],
  stages: [
    { id: "split", title: "Split into folds", detail: "Shuffle the data and deal it into k equal folds (here 5). Each fold will be held out once.", pseudo: "folds = shuffle(data).split(k)" },
    { id: "fold", title: "Train on k − 1, score on the one left out", detail: "For each candidate setting and each fold: fit on the other folds, measure error on the held-out fold, which the fit never saw.", pseudo: "for f in folds: fit(data - f); score(f)" },
    { id: "average", title: "Average the fold scores", detail: "One number per candidate, using every point for validation exactly once. Big differences between folds mean high variance.", pseudo: "cv_error = mean(scores)" },
    { id: "pick", title: "Pick the best and retrain on everything", detail: "Choose the setting with the lowest average error, then fit it once on all the data. Report the final score on a separate test set.", pseudo: "best = argmin(cv_error); fit(all data)" },
  ],
  legend: [
    { tone: "current", label: "Training data" },
    { tone: "compare", label: "Validation data / average fit" },
    { tone: "visited", label: "Fitted curve" },
  ],
  complexity: {
    time: "O(k × candidates × cost of one fit)",
    space: "O(n)",
    why: "k-fold cross-validation fits the model k times for every setting it tries, so it is k times as expensive as a single validation split. Ridge itself costs the same as ordinary least squares; lasso needs an iterative solver.",
  },
  pitfalls: [
    "Choosing by training error: the most flexible model always wins, and it is usually the worst on new data.",
    "Data leakage: scaling, feature selection or anything else fitted on all the data before splitting quietly lets validation data influence training. Fit those steps inside each fold.",
    "Reusing the test set to make choices. Once it has guided a decision, it is no longer an honest estimate.",
    "Shuffling time series or grouped data (several rows per patient) into random folds: the model sees the future or the same patient on both sides. Split by time or by group.",
    "Penalising unscaled features: the penalty hits features with small units hardest. Standardise first, and don't penalise the intercept.",
  ],
  tryThis: [
    "Slide the degree from 0 to 14 with validation points shown, and watch the two errors part ways.",
    "Compare degree 1 and degree 12 in the bias–variance section: one is consistently wrong, the other is wrong in a new way every time.",
    "Give the degree-12 model 200 points: the swings disappear without changing the model at all.",
    "Raise L2 strength from 0 until validation error bottoms out, then keep going until it underfits. Repeat with L1 and count the zero weights.",
    "Step through cross-validation and notice how much degree 12's fold scores disagree.",
  ],
  python: overfittingPy,
};

export const overfittingGuideStepFor = (s: CvStep) => s.phase;

export const knnGuide: AlgorithmGuide = {
  title: "K-Nearest Neighbours",
  whenToUseHeading: ML_HEADING,
  idea: [
    "K-nearest neighbours (KNN) classifies a new point by finding the k training points closest to it and taking a vote. There is no training step: the model is the stored data, which is why it's called a lazy learner.",
    "Everything rests on the distance. Euclidean (straight line) is the usual choice, Manhattan (along the axes) another. Because distance mixes all the features, they must be on comparable scales: standardise them first.",
    "k controls the trade-off. k = 1 memorises the training data, noise included (overfitting); a very large k ignores local structure and predicts the biggest class (underfitting). Choose k by cross-validation. Votes can also be weighted by 1 / distance so closer neighbours count for more.",
  ],
  whenToUse: [
    "Small to medium datasets with few features, where similar inputs really do have similar labels.",
    "Recommendations and search over embeddings (“find the items most like this one”), and as a fast baseline before training anything.",
    "Interview favourites: “how do you pick k?”, “why must features be scaled?”, “what is the curse of dimensionality?”, “what does KNN cost at prediction time?”.",
  ],
  stages: [
    { id: "query", title: "Take the new point", detail: "KNN does nothing until asked: a new, unlabelled point arrives.", pseudo: "q = new point" },
    { id: "measure", title: "Measure every distance", detail: "Distance from the new point to each training point, with the chosen metric.", pseudo: "d[i] = dist(q, X[i])" },
    { id: "sort", title: "Sort by distance", detail: "Rank the training points from nearest to farthest. (A heap or a search index avoids a full sort.)", pseudo: "order = argsort(d)" },
    { id: "neighbour", title: "Take the k nearest", detail: "Keep the first k. The neighbourhood is a circle (Euclidean) or a diamond (Manhattan) reaching the k-th point.", pseudo: "nn = order[:k]" },
    { id: "vote", title: "Vote", detail: "Majority class among the neighbours, optionally weighted by 1 / distance. Break ties by the nearest tied point.", pseudo: "return mode(y[nn])" },
  ],
  legend: [
    { tone: "current", label: "Teal class" },
    { tone: "visited", label: "Violet class" },
    { tone: "compare", label: "Amber class" },
  ],
  complexity: {
    time: "O(n · d) per prediction",
    space: "O(n · d)",
    why: "Training is free, but every prediction measures the distance to all n stored points of d features each, so the whole dataset is kept in memory. KD-trees and ball trees speed up low-dimensional search; approximate indexes like HNSW scale to millions of high-dimensional vectors.",
  },
  pitfalls: [
    "Forgetting to scale: features in big units (income, metres) drown out the rest.",
    "k = 1 or very small k on noisy data: every mislabelled point carves out its own region.",
    "Too many features: in high dimensions all distances look alike, so neighbours stop being meaningful. Reduce dimensions or use learned embeddings.",
    "Imbalanced classes: with a large k the majority class wins most votes. Weight by distance, or by class.",
    "Slow predictions on big datasets: use an index, or a model that learns a compact rule.",
  ],
  tryThis: [
    "Set k = 1 with the map on and find the islands made by single mislabelled points, then raise k and watch them disappear.",
    "Switch Euclidean to Manhattan and watch the neighbourhood turn from a circle into a diamond.",
    "Move the new point onto a boundary and compare equal votes with 1 / distance votes.",
    "Click an older buyer in the scaling plot with raw units, then standardise and compare their neighbours' ages.",
    "Step the dimensions from 2 to 1000 and watch the histogram squeeze toward 1.",
  ],
  python: knnPy,
};

export const knnGuideStepFor = (s: KnnStep) => s.phase;

export const pcaGuide: AlgorithmGuide = {
  title: "Principal Component Analysis",
  whenToUseHeading: ML_HEADING,
  idea: [
    "Principal component analysis (PCA) finds new axes for your data: the direction along which the points spread out most (PC1), then the most-spread direction at right angles to it (PC2), and so on. Keep the first few and you have fewer features that still hold most of the variation.",
    "The components are the eigenvectors of the covariance matrix, and each eigenvalue is the variance along its component. Its share of the total is the explained variance. Picking the line of most spread is the same as picking the line that loses least when you project onto it.",
    "Centre the data first, and standardise it when the features are in different units, or the feature with the biggest numbers takes over. PCA is linear and unsupervised: it finds flat directions of variance and never looks at labels.",
  ],
  whenToUse: [
    "Plotting data with many features (embeddings, gene expression, survey answers) in 2-D or 3-D to see its shape.",
    "Shrinking features before another model: faster training, less noise, and less of the curse of dimensionality for distance-based methods such as KNN.",
    "Interview favourites: “what are the principal components?”, “why centre and scale?”, “how many components do you keep?”, “how does PCA relate to SVD?”, “when would PCA fail?”.",
  ],
  stages: [
    { id: "centre", title: "Centre the data", detail: "Subtract each feature's mean (and divide by its standard deviation, if standardising) so the components pass through the middle of the cloud.", pseudo: "Z = (X - mean) / std" },
    { id: "covariance", title: "Build the covariance matrix", detail: "A d × d matrix: each feature's variance on the diagonal, how pairs of features move together off it.", pseudo: "C = Zᵀ Z / (n - 1)" },
    { id: "iterate", title: "Power iteration", detail: "Start from any vector and repeatedly multiply by C and rescale. It turns toward the eigenvector with the largest eigenvalue.", pseudo: "v = C v / |C v|  until it stops moving" },
    { id: "component", title: "Record the component", detail: "The settled vector is a principal component; vᵀCv is the variance along it. Deflate C (remove that direction) and iterate again for the next one.", pseudo: "λ = vᵀ C v;  C = C - λ v vᵀ" },
    { id: "project", title: "Project", detail: "Each point's new coordinates are its dot products with the kept components. Rebuild an approximation as mean + Σ score × component.", pseudo: "scores = Z · [pc1 … pck]" },
  ],
  legend: [
    { tone: "compare", label: "Power iteration's arrow, and projected points" },
    { tone: "current", label: "PC1" },
    { tone: "visited", label: "PC2" },
  ],
  complexity: {
    time: "O(n · d² + d³)",
    space: "O(d²)",
    why: "Building the covariance matrix costs n · d², and a full eigendecomposition d³. Power iteration for the top k components costs about k · d² per iteration. Libraries use the SVD of the centred data, O(n · d · min(n, d)), or randomised SVD to get just the top k fast.",
  },
  pitfalls: [
    "Forgetting to standardise features in different units: the one with the biggest numbers becomes PC1.",
    "Forgetting to centre: the first “component” then just points at the mean.",
    "Assuming high variance means useful for prediction: PCA ignores the labels, and a small-variance direction can be the one that separates the classes.",
    "Expecting it to unroll curved data: PCA only finds flat directions. Use t-SNE, UMAP or an autoencoder.",
    "Fitting PCA on all the data before splitting: fit it on the training set only, then apply it to the test set.",
  ],
  tryThis: [
    "Spin the line slowly and watch the kept and lost spreads always add up to the same total.",
    "Step through power iteration and see how few multiplications it takes to swing from straight across to PC1.",
    "Switch the school scores between raw units and standardised, and watch PC1's weights change.",
    "Rebuild a digit from 0, 1, 3, 10 and 40 components. When can you first tell which digit it is?",
  ],
  python: pcaPy,
};

export const pcaGuideStepFor = (s: PcaStep) => s.phase;

export const svmGuide: AlgorithmGuide = {
  title: "Support Vector Machine",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A support vector machine (SVM) separates two classes with the line (or plane) that leaves the widest empty street, the margin, between them. The decision is the sign of f(x) = w·x + b; the street's edges are f = ±1 and its width is 2 / |w|, so maximising the margin means minimising |w|.",
    "Only the points on the edge of the street, the support vectors, decide where it goes: w is a weighted sum of them, and every other point has weight zero. Real data overlaps, so a soft margin allows violations at a cost: minimise ½|w|² + C·Σ max(0, 1 − y·f(x)), the hinge loss. Small C gives a wide, tolerant street; big C a narrow, strict one.",
    "The kernel trick: the solution only uses dot products between points, so replacing them with a kernel K(u, v), such as the polynomial (u·v + 1)ᵈ or the RBF exp(−γ|u − v|²), fits a straight street in a bigger feature space, which is a curved boundary in the original one.",
  ],
  whenToUse: [
    "Small to medium datasets with many features, such as text classification, where a clean margin generalises well.",
    "Non-linear boundaries with an RBF kernel when you have thousands, not millions, of rows.",
    "Interview favourites: “what is a support vector?”, “what do C and γ do?”, “explain the kernel trick”, “hinge loss vs logistic loss”, “why scale the features?”.",
  ],
  stages: [
    { id: "init", title: "Start", detail: "w = 0 and b = 0: every point is inside the (infinitely wide) street, so every point has a hinge loss of 1.", pseudo: "w = 0; b = 0" },
    { id: "score", title: "Find the violators", detail: "Score each point with y·f(x). Those below 1 are inside the street or on the wrong side; only they contribute to the gradient.", pseudo: "V = { i : yᵢ (w·xᵢ + b) < 1 }" },
    { id: "update", title: "Step down the loss", detail: "Shrink w a little (widening the street) and move w, b toward pushing the violators out.", pseudo: "w -= lr (λ w − mean over V of yᵢ xᵢ);  b += lr · mean over V of yᵢ" },
    { id: "done", title: "Support vectors decide", detail: "At the optimum, the points on or inside the street are the support vectors. Exact solvers such as SMO solve the dual problem, which also allows kernels.", pseudo: "predict(x) = sign(w·x + b)" },
  ],
  legend: [
    { tone: "current", label: "Teal class (−1)" },
    { tone: "compare", label: "Amber class (+1)" },
    { tone: "swap", label: "Points pushing on the line" },
  ],
  complexity: {
    time: "O(n · d) per epoch (linear); O(n² to n³) for kernel SVMs",
    space: "O(d) linear; O(n²) kernel matrix",
    why: "A linear SVM trained by (sub-)gradient descent touches each point once per epoch. A kernel SVM compares pairs of points, so training grows between quadratically and cubically with n; prediction costs one kernel evaluation per support vector.",
  },
  pitfalls: [
    "Not scaling features: the margin is a distance, so the feature with the biggest units dominates.",
    "Setting C or γ too high: a narrow street or islands around single points, which memorise the training data.",
    "Reading f(x) as a probability: it is a distance-like score. Use Platt scaling (probability=True in scikit-learn) if you need probabilities.",
    "Using a kernel SVM on a huge dataset: the n² kernel matrix is too slow and too big. Use LinearSVC, SGD, or a tree ensemble.",
  ],
  tryThis: [
    "Turn your own street until it matches the widest one, then switch to the SVM's street and compare.",
    "Remove a point that isn't ringed: nothing moves. Remove a ringed one: the street jumps.",
    "Slide C from 0.01 to 100 and watch the street narrow and the support vectors drop.",
    "Pick the RBF kernel and push γ to the top: almost every point becomes a support vector.",
  ],
  python: svmPy,
};

export const svmGuideStepFor = (s: SvmTrainStep) => s.phase;

export const clusteringGuide: AlgorithmGuide = {
  title: "DBSCAN & Hierarchical Clustering",
  whenToUseHeading: ML_HEADING,
  idea: [
    "K-Means assumes round clusters and needs k up front. Two other families avoid both. DBSCAN (density-based spatial clustering of applications with noise) defines a cluster as a dense region: a point with at least minPts points within distance ε (itself included) is a core point; core points within ε of each other share a cluster; a non-core point within ε of a core point joins as a border point; everything else is noise. It finds clusters of any shape and decides how many there are.",
    "Hierarchical (agglomerative) clustering starts with every point as its own cluster and repeatedly merges the two closest clusters until one is left. The record of merges is a tree, the dendrogram, with each merge drawn at its distance. Cutting the tree at a height (or at k clusters) gives a flat clustering, so one run serves every k.",
    "The linkage decides what “closest clusters” means: single (closest pair of points) follows chains and curves but is fooled by noise bridges; complete (farthest pair) and average make compact groups; Ward merges the pair that adds least to the within-cluster squared error, giving K-Means-like round clusters.",
  ],
  whenToUse: [
    "DBSCAN: clusters of odd shapes, data with outliers to flag (fraud, sensor glitches, GPS stop detection), and when you don't know how many clusters there are.",
    "Hierarchical: small to medium data where the nested structure itself matters (taxonomies, gene expression, customer segments at several levels), or when you want to choose k by looking at the dendrogram.",
    "Interview favourites: “what do ε and minPts do?”, “core vs border vs noise?”, “how do you pick ε?” (the k-distance elbow), “where does DBSCAN fail?” (uneven density), “single vs complete vs Ward linkage?”, “how do you read a dendrogram?”.",
  ],
  stages: [
    { id: "start", title: "Start: nothing grouped", detail: "DBSCAN starts with every point unvisited. Hierarchical clustering starts with every point as a cluster of one.", pseudo: "label = [UNVISITED] * n   |   clusters = [{p} for p in X]" },
    { id: "seed", title: "Find a core point", detail: "Take the next unvisited point and count the points within ε. With at least minPts, it is core: start a new cluster and queue its neighbours.", pseudo: "if |N_ε(p)| ≥ minPts: c += 1; label[p] = c; queue = N_ε(p)" },
    { id: "expand", title: "Grow the cluster", detail: "Pop a queued point and give it the cluster. If it is core too, queue its unclaimed neighbours, so the cluster spreads through every dense path.", pseudo: "q = queue.pop(); label[q] = c; if |N_ε(q)| ≥ minPts: queue += N_ε(q)" },
    { id: "noise", title: "Mark noise", detail: "A point with too few neighbours that no cluster has claimed is noise, for now. A later cluster can still claim it as a border point.", pseudo: "else: label[p] = NOISE" },
    { id: "labels", title: "Clusters and noise", detail: "Every point is a core or border point of some cluster, or noise. The number of clusters came out of the data.", pseudo: "return label" },
    { id: "merge", title: "Merge the closest pair", detail: "Find the two clusters with the smallest linkage distance and merge them; record the merge and its height for the dendrogram.", pseudo: "A, B = argmin d(A, B); merge(A, B); record(A, B, d)" },
    { id: "cut", title: "Cut the dendrogram", detail: "Once one cluster is left the tree is complete. A horizontal cut at height h keeps the merges below h; the branches it crosses are the clusters.", pseudo: "labels = cut(tree, h)  # or keep k clusters" },
  ],
  legend: [
    { tone: "current", label: "A cluster (each cluster gets its own colour)" },
    { tone: "idle", label: "Noise, or a point not yet visited" },
    { tone: "compare", label: "Queued to be expanded" },
    { tone: "swap", label: "The dendrogram's cut line" },
  ],
  complexity: {
    time: "DBSCAN O(n log n) with a spatial index, O(n²) without; agglomerative O(n²) to O(n³)",
    space: "DBSCAN O(n); agglomerative O(n²)",
    why: "DBSCAN does one ε-range query per point; a KD-tree or ball tree makes each about log n in low dimensions. Agglomerative clustering keeps the n × n distance matrix and does n − 1 merges, each scanning for the closest pair: O(n³) naively, O(n²) with SLINK (single) or a priority queue per cluster.",
  },
  pitfalls: [
    "Unscaled features: ε is one distance in every direction, so standardise first, exactly as for KNN.",
    "Uneven density: one ε can't fit a tight cluster and a sparse one at once. Use HDBSCAN (or OPTICS), which tries every ε.",
    "High dimensions: distances bunch together, so the ε-neighbourhoods stop meaning anything. Reduce dimensions first (PCA or UMAP).",
    "Single linkage and noise: one stray chain of points can join two clusters. Prefer average or Ward on noisy data.",
    "Hierarchical clustering on big data: the distance matrix for 100,000 points holds 5 billion pairs, about 40 GB. Sample, or use DBSCAN / mini-batch K-Means.",
  ],
  tryThis: [
    "Compare K-Means and DBSCAN on Moons and Rings, then on Uneven density, where the winner changes.",
    "Step through DBSCAN and watch a noise point turn into a border point when a cluster reaches it.",
    "Drag ε along the k-distance curve: put it just under the elbow, then far above and far below.",
    "Grow the dendrogram with single and then Ward linkage, and cut both at 3 clusters.",
    "In Linkage matters, turn the scattered noise off and on and watch single linkage go from perfect to useless.",
  ],
  python: clusteringPy,
};

export const clusteringGuideStepFor = (s: DbscanStep | AggloStep) =>
  s.phase === "done" ? ("queue" in s ? "labels" : "cut") : s.phase;

export const cnnGuide: AlgorithmGuide = {
  title: "Convolutional Neural Network",
  whenToUseHeading: ML_HEADING,
  idea: [
    "A convolutional layer slides a small grid of weights, a kernel, across the picture. At each position it multiplies the pixels under it by its weights and adds them up, writing one number of the output: a feature map that is large wherever the kernel's pattern appears. Libraries compute cross-correlation (no kernel flip) and call it convolution.",
    "Two ideas make it work on pictures. Locality: each output looks only at a small neighbourhood. Weight sharing: the same kernel is used at every position, so a pattern is found wherever it is (moving the input moves the feature map: equivariance), and a layer needs only k·k·channels weights per kernel, whatever the picture's size.",
    "A CNN stacks conv → ReLU → pooling blocks. Pooling (usually 2×2 max) shrinks each map, so deeper layers see more of the picture and combine edges into parts and parts into objects. A dense layer at the end turns the features into class scores. Training learns every kernel by backpropagation; a kernel's gradient is the input convolved with the output's gradient.",
  ],
  whenToUse: [
    "Anything on a grid: photos, medical scans, satellite images, audio spectrograms, game boards; and 1-D kernels for signals and text.",
    "Small to medium image datasets, or fine-tuning a pretrained CNN (ResNet, EfficientNet), where CNNs' built-in assumptions still beat Vision Transformers.",
    "Interview favourites: “output size for this kernel, stride and padding?”, “how many parameters in this layer?”, “why weight sharing?”, “what does pooling do?”, “equivariance vs invariance”, “receptive field of stacked layers”, “1×1 convolutions?”.",
  ],
  stages: [
    { id: "start", title: "Size the output", detail: "Pad the input with p rings of zeros if asked. A k×k kernel moving s pixels at a time fits ⌊(n + 2p − k) / s⌋ + 1 times across.", pseudo: "m = (n + 2p - k) // s + 1" },
    { id: "slide", title: "Multiply and add", detail: "For each output cell, take the k×k window under the kernel, multiply pixel by weight and sum, plus the bias. The same weights are used at every position.", pseudo: "out[i][j] = b + Σ_a Σ_b w[a][b] · x[i·s + a][j·s + b]" },
    { id: "done", title: "Feature map, then ReLU and pool", detail: "The finished map shows where the pattern is. ReLU keeps the positive matches; 2×2 max pooling halves each side. Stack more blocks, then a dense layer and softmax.", pseudo: "h = max_pool(relu(conv(x, w)))" },
  ],
  legend: [
    { tone: "current", label: "Positive values" },
    { tone: "compare", label: "Negative values" },
    { tone: "swap", label: "The kernel's current window" },
  ],
  complexity: {
    time: "O(H · W · k² · C_in · C_out) per conv layer",
    space: "O(k² · C_in · C_out) weights; O(H · W · C_out) activations",
    why: "Every output position of every output channel does k² · C_in multiply-adds. The weights don't depend on the picture's size, but the arithmetic and the stored activations do, which is why CNNs need GPUs and why pooling and stride matter.",
  },
  pitfalls: [
    "Getting the output size wrong: use ⌊(n + 2p − k) / s⌋ + 1, and remember the channel dimension (a 3×3 kernel on RGB has 27 weights).",
    "Expecting rotation or scale invariance: convolution only handles shifts. Augment the training data with rotations, crops and flips.",
    "Training from scratch on a small dataset: start from a pretrained network and fine-tune instead.",
    "Forgetting that pooling only gives local tolerance: a big shift still changes the pooled maps.",
  ],
  tryThis: [
    "Type your own kernel whose weights add up to 0 and see that blank and solid areas both vanish.",
    "Step through with stride 2 and padding 1, and check the output size formula against the grid.",
    "Move the digit by 1 pixel and compare the unchanged cells before and after pooling, then move it 3.",
    "Train the tiny CNN and watch its random kernels change into patterns that pick out strokes; note the gap between training and test accuracy.",
  ],
  python: cnnPy,
};

export const cnnGuideStepFor = (s: ConvStep) => s.phase;

export const vectorSearchGuide: AlgorithmGuide = {
  title: "Vector Search (HNSW)",
  whenToUseHeading: ML_HEADING,
  idea: [
    "Vector search finds the stored vectors nearest to a query vector. Exact (brute-force) search measures all n vectors of d numbers: always right, but O(n·d) per query. Approximate nearest-neighbour (ANN) indexes measure far fewer vectors and return most of the true neighbours; the share returned is the recall.",
    "Graph indexes link each vector to nearby ones. NSW is one such graph: greedy hops toward the query, but it can stop in a local minimum. HNSW stacks sparser graphs on top (each point reaches layer l with probability M^−l), searches greedily from the top, and finishes with a beam search of width ef on the bottom layer.",
    "Other families: IVF splits the space into k-means cells and searches only the nprobe nearest cells; product quantisation (PQ) compresses each vector into a few bytes of codebook ids; LSH hashes with random hyperplanes so near vectors tend to share a bucket. Production systems combine them, such as IVF-PQ with re-ranking.",
  ],
  whenToUse: [
    "Retrieval for RAG, semantic search, recommendations and de-duplication over embeddings, once brute force is too slow (roughly beyond 100k vectors or for many queries a second).",
    "HNSW when the index fits in memory and recall matters; IVF or IVF-PQ when memory is tight or the collection is huge; brute force for small sets and for measuring the recall of any index.",
    "Interview favourites: “how does HNSW work?”, “what do M, efConstruction and ef do?”, “HNSW vs IVF?”, “what is product quantisation?”, “how do you measure recall?”, “why don't KD-trees work in high dimensions?”.",
  ],
  stages: [
    { id: "enter", title: "Enter at the top", detail: "Start at the single entry point on the highest layer, which has only a handful of nodes and long links.", pseudo: "cur = entry_point; L = top_layer" },
    { id: "greedy", title: "Greedy hops", detail: "On an upper layer, move to whichever neighbour is closer to the query; stop when none is.", pseudo: "while some nb in N_L(cur) is closer: cur = nb" },
    { id: "descend", title: "Drop a layer", detail: "Keep the same node and move down to the next, denser layer with shorter links.", pseudo: "L = L - 1" },
    { id: "expand", title: "Beam search on layer 0", detail: "Keep the ef best nodes found; repeatedly expand the nearest unexpanded candidate's neighbours; stop when the next candidate is worse than the worst kept.", pseudo: "W = search_layer(q, cur, ef, layer=0)" },
    { id: "done", title: "Return the k nearest", detail: "The k best of the ef kept. Bigger ef means more distances measured and higher recall.", pseudo: "return top_k(W)" },
  ],
  legend: [
    { tone: "compare", label: "The search path and measured vectors" },
    { tone: "current", label: "Best found so far" },
    { tone: "found", label: "True nearest neighbours" },
  ],
  complexity: {
    time: "about O(log n) per query (HNSW); O(n · d) brute force",
    space: "O(n · d + n · M) for HNSW",
    why: "HNSW visits a few nodes per layer across about log_M(n) layers, plus an ef-wide beam at the bottom; each visit measures one d-dimensional distance. Building costs about n · log n · efConstruction distance checks. IVF measures nlist centres plus about n · nprobe / nlist vectors; PQ stores m bytes per vector instead of 4d.",
  },
  pitfalls: [
    "Assuming recall is 100%: measure it against brute force on a sample of queries, then tune ef or nprobe.",
    "Mixing metrics: if the model expects cosine similarity, normalise the vectors (or use the inner-product metric).",
    "Ignoring memory: HNSW keeps full vectors plus links in RAM; at large scale use PQ or a disk-based index.",
    "Heavy metadata filters: they can break graph traversal and silently lower recall. Use the database's filter-aware search.",
    "IVF cells trained on old data drift as new vectors arrive: retrain the centres from time to time.",
  ],
  tryThis: [
    "In NSW, compare greedy and beam search on the tricky query: see the local minimum, then the escape.",
    "Step through HNSW and count how few vectors the upper layers measure before reaching layer 0.",
    "Put an IVF query right on a cell wall with nprobe = 1, then raise nprobe until recall hits 100%.",
    "Add LSH planes one at a time and watch the bucket shrink until a true neighbour falls out.",
    "In the benchmark, find the cheapest setting of each index that reaches 95% recall.",
  ],
  python: vectorSearchPy,
};

export const vectorSearchGuideStepFor = (s: HnswStep) => s.phase;
