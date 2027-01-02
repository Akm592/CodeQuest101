// Where to go from each ML & AI page, and why. Shown by RelatedTopics at the
// end of the page. The Previous and Next links already cover the topics on
// either side, so those are left out here.

export interface RelatedTopic {
  key: string;
  why: string;
}

const t = (key: string, why: string): RelatedTopic => ({ key, why });

export const RELATED_TOPICS: Record<string, RelatedTopic[]> = {
  // Foundations
  gradientDescent: [
    t("neuralNetwork", "Uses these same downhill steps to train many weights at once."),
    t("logisticRegression", "Trains a yes-or-no classifier with the same steps."),
    t("gradientBoosting", "A similar idea, where each step adds a small tree."),
  ],
  linearRegression: [
    t("neuralNetwork", "Joins many weighted sums like this one together."),
    t("overfitting", "What happens when the line is allowed to bend too much."),
    t("pca", "Also finds a best line, but measures the distance another way."),
  ],
  logisticRegression: [
    t("neuralNetwork", "One neuron with a sigmoid does the same job. See what more of them can do."),
    t("evaluationMetrics", "Move the cut-off, and see which mistakes you trade."),
    t("svm", "Another way to draw the border: find the widest gap."),
  ],
  overfitting: [
    t("decisionTree", "A model that memorises easily if you let it grow."),
    t("randomForest", "Averages many trees to calm that down."),
    t("knn", "One neighbour memorises. More neighbours smooth things out."),
  ],
  evaluationMetrics: [
    t("logisticRegression", "Where the scores and the cut-off come from."),
    t("naiveBayes", "A spam filter, where the two kinds of mistake cost different amounts."),
  ],
  pVsNp: [
    t("dynamicProgramming", "Solve the small parts once, instead of trying everything."),
    t("nQueens", "Try, get stuck, go back: one way to search a huge number of choices."),
  ],

  // Classic models
  knn: [
    t("vectorSearch", "Finds close neighbours among many vectors without checking them all."),
    t("embeddings", "Turns words into points, so that being close means something."),
    t("overfitting", "Why asking only one neighbour is risky."),
  ],
  naiveBayes: [
    t("logisticRegression", "Another way to get a probability for yes or no."),
    t("evaluationMetrics", "Count what a spam filter gets wrong."),
  ],
  decisionTree: [
    t("gradientBoosting", "Builds small trees one after another, each fixing what's left."),
    t("overfitting", "Why a tree shouldn't keep growing."),
  ],
  randomForest: [
    t("overfitting", "The problem a forest is built to calm."),
    t("evaluationMetrics", "Judge a classifier by more than accuracy."),
  ],
  gradientBoosting: [
    t("gradientDescent", "The step-by-step idea behind the name."),
    t("decisionTree", "How each of the small trees is built."),
    t("overfitting", "Why too many rounds can hurt."),
  ],
  svm: [
    t("logisticRegression", "Also draws a border, but by probability instead of by gap."),
    t("overfitting", "What a border that bends too much does to you."),
  ],
  kMeans: [
    t("vectorSearch", "Uses clusters like these to search only part of the data."),
    t("knn", "The name sounds alike, but it learns from labelled examples."),
    t("pca", "Squeezes many columns into two, so you can see the clusters."),
  ],
  clustering: [
    t("embeddings", "Words as points, where groups share a meaning."),
    t("knn", "Uses the same distances to make predictions."),
  ],
  pca: [
    t("embeddings", "Word vectors have many dimensions. See them drawn on a flat page."),
    t("lora", "Also rebuilds a big table of numbers from a few directions."),
  ],

  // Deep learning and language models
  neuralNetwork: [
    t("transformer", "The kind of network behind today's language models."),
    t("gradientDescent", "How the weights find their way downhill."),
    t("overfitting", "What to watch for while a network trains."),
  ],
  cnn: [
    t("attention", "Lets every part look at every other part, not only the ones nearby."),
    t("overfitting", "Why a perfect score on the training pictures isn't enough."),
  ],
  tokenization: [
    t("transformer", "What a model does with the tokens next."),
    t("sampling", "How a model picks the next token to write."),
    t("kvCache", "Why every extra token takes up memory."),
  ],
  embeddings: [
    t("vectorSearch", "Finds the closest vectors quickly."),
    t("rag", "Uses closeness in meaning to find text for a model to read."),
    t("transformer", "Where embeddings go in first."),
  ],
  attention: [
    t("kvCache", "Why a model keeps its keys and values instead of making them again."),
    t("sampling", "How a model's final output becomes the next word."),
    t("lora", "How to adapt a trained model by changing very little of it."),
  ],
  transformer: [
    t("mixtureOfExperts", "Swaps one part of the layer for many experts, and runs only a few."),
    t("sampling", "Turns the final scores into an actual word."),
    t("lora", "Teaches a finished model something new without retraining all of it."),
  ],
  kvCache: [
    t("attention", "Where keys, values and queries come from."),
    t("sampling", "How each new word is chosen."),
    t("quantization", "Stores each number in fewer bits, which leaves more room for the cache."),
  ],
  mixtureOfExperts: [
    t("transformer", "The layer that the experts fit into."),
    t("lora", "Small add-ons you can swap, all on one shared model."),
    t("quantization", "Another way to make a huge model cheaper to run."),
  ],
  sampling: [
    t("transformer", "Where the scores for each word come from."),
    t("kvCache", "Why writing the next word doesn't mean starting again."),
    t("tokenization", "What a token really is."),
  ],
  decoding: [
    t("kvCache", "What makes writing one word at a time affordable."),
    t("transformer", "The model that gives each word its probability."),
  ],
  lora: [
    t("kvCache", "The other thing that fills a graphics card."),
    t("transformer", "The layers that LoRA adds to."),
    t("rag", "Gives a model new facts without training it."),
  ],

  quantization: [
    t("kvCache", "The other thing that fills your memory while a model runs."),
    t("transformer", "What all those numbers are for."),
    t("mixtureOfExperts", "Another way to make a huge model cheaper to run."),
  ],

  // Building with models
  vectorSearch: [
    t("embeddings", "Where the vectors come from."),
    t("knn", "The exact search that this one speeds up."),
    t("advancedRag", "Mixes vector search with ordinary keyword search."),
  ],
  rag: [
    t("embeddings", "How text becomes something you can search by meaning."),
    t("lora", "For changing how a model behaves, not what it can look up."),
    t("mcp", "A standard way to connect a model to outside tools and data."),
  ],
  advancedRag: [
    t("vectorSearch", "How the closest passages are found quickly."),
    t("evaluationMetrics", "Precision and recall, which also score a search."),
  ],
  aiAgents: [
    t("rag", "A simpler way to give a model something to read."),
    t("kvCache", "Agents send long prompts again and again. See how the repeated part is reused."),
    t("sampling", "Why the same question can get different answers."),
  ],
  mcp: [
    t("rag", "Another way to bring outside knowledge to a model."),
    t("advancedRag", "Better ways to find what a model should read."),
  ],
};
