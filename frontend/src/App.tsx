import { useEffect, lazy, Suspense } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate
} from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import ProgressSync from "./components/progress/ProgressSync";
import { warmBackend } from "./lib/api";
import HomePage from "./components/HomePage";
import { LoginPage } from "./components/Auth/Login";
import { AuthCallback } from "./components/Auth/AuthCallback";

import { SignUpPage } from "./components/Auth/SignUpPage";
import { ForgotPassword } from "./components/Auth/ForgotPassword";
import NotFoundPage from "./components/404";
import About from "./components/About";
import ScrollToHash from "./components/ScrollToHash";
import Seo from "./components/Seo";
import VisualizationDirectory from "./components/VisualizationDirectory";
import LearningPath from "./components/LearningPath";
import { NEETCODE_PATH, OLD_NEETCODE_PATH } from "./lib/learningPath";
import VisualizerPage from "./components/Visualizer/VisualizerPage";
import { systemDesignChrome } from "./components/systemDesign/section";
import { allVisualizations, type VisualizationKey, visualizations } from "./components/homepage/catalog";
import { canGoBack, directoryFor } from "./lib/navigation";
import RelatedArticles from "./components/articles/RelatedArticles";
import RelatedTopics from "./components/RelatedTopics";
import TopicEnd from "./components/progress/TopicEnd";

// Visualizers, lazily loaded.
//
// Every one of these sits behind its own route and none is needed for first
// paint, while the app previously shipped as a single 3.1 MB chunk that Vite
// warned about on every build. Splitting them here is what keeps adding
// visualizers from making the landing page slower.
const MyProgress = lazy(() => import("./components/progress/MyProgress"));
const ChatInterface = lazy(() => import("./components/chatbot/chatBot"));
const BinarySearchVisualizer = lazy(() => import("./components/BinarySearchVisualizer"));
const ArraysHashingPage = lazy(() => import("./components/patterns/ArraysHashingPage"));
const TwoPointersPage = lazy(() => import("./components/patterns/TwoPointersPage"));
const SlidingWindowPage = lazy(() => import("./components/patterns/SlidingWindowPage"));
const StackPage = lazy(() => import("./components/patterns/StackPage"));
const BinarySearchPage = lazy(() => import("./components/patterns/BinarySearchPage"));
const LinkedListPage = lazy(() => import("./components/patterns/LinkedListPage"));
const TreesPage = lazy(() => import("./components/patterns/TreesPage"));
const TriesPage = lazy(() => import("./components/patterns/TriesPage"));
const HeapPage = lazy(() => import("./components/patterns/HeapPage"));
const BacktrackingPage = lazy(() => import("./components/patterns/BacktrackingPage"));
const GraphsPage = lazy(() => import("./components/patterns/GraphsPage"));
const AdvancedGraphsPage = lazy(() => import("./components/patterns/AdvancedGraphsPage"));
const Dp1Page = lazy(() => import("./components/patterns/Dp1Page"));
const Dp2Page = lazy(() => import("./components/patterns/Dp2Page"));
const GreedyPage = lazy(() => import("./components/patterns/GreedyPage"));
const IntervalsPage = lazy(() => import("./components/patterns/IntervalsPage"));
const MathPage = lazy(() => import("./components/patterns/MathPage"));
const BitsPage = lazy(() => import("./components/patterns/BitsPage"));
const SortingAlgorithmVisualizer = lazy(() => import("./components/SortingAlgorithmVisualizer"));
const LinkedListVisualizer = lazy(() => import("./components/LinkedListVisualizer"));
const LongestSubarraySumKVisualizer = lazy(() => import("./components/LongestSubarraySumKVisualizer"));
const SpiralMatrixAnimation = lazy(() => import("./components/SpiralAnimation"));
const RotateImageVisualizer = lazy(() => import("./components/RotateImageVisualizer"));
const BinaryTreeTraversalVisualizer = lazy(() => import("./components/BinaryTreeTraversalVisualizer"));
const StackAndQueueVisualizer = lazy(() => import("./components/StackVisualizater"));
const FloydsAlgorithmVisualizer = lazy(() => import("./components/FloydsAlgorithmVisualizer"));
const TreeVisualizer = lazy(() => import("./components/TreeVisualizer"));
const NeuralNetworkTrainer = lazy(() => import("./components/ml/NeuralNetworkTrainer"));
const GradientDescentVisualizer = lazy(() => import("./components/ml/GradientDescentVisualizer"));
const LinearRegressionVisualizer = lazy(() => import("./components/ml/LinearRegressionVisualizer"));
const KMeansVisualizer = lazy(() => import("./components/ml/KMeansVisualizer"));
const AttentionVisualizer = lazy(() => import("./components/ml/AttentionVisualizer"));
const SamplingVisualizer = lazy(() => import("./components/ml/SamplingVisualizer"));
const RagVisualizer = lazy(() => import("./components/ml/RagVisualizer"));
const AiAgentsCourse = lazy(() => import("./components/ml/aiAgents/AiAgentsCourse"));
const AdvancedRagCourse = lazy(() => import("./components/ml/advancedRag/AdvancedRagCourse"));
const LogisticRegressionVisualizer = lazy(() => import("./components/ml/LogisticRegressionVisualizer"));
const OverfittingVisualizer = lazy(() => import("./components/ml/OverfittingVisualizer"));
const KnnVisualizer = lazy(() => import("./components/ml/KnnVisualizer"));
const PcaVisualizer = lazy(() => import("./components/ml/PcaVisualizer"));
const SvmVisualizer = lazy(() => import("./components/ml/SvmVisualizer"));
const ClusteringVisualizer = lazy(() => import("./components/ml/ClusteringVisualizer"));
const CnnVisualizer = lazy(() => import("./components/ml/CnnVisualizer"));
const VectorSearchVisualizer = lazy(() => import("./components/ml/VectorSearchVisualizer"));
const DecisionTreeVisualizer = lazy(() => import("./components/ml/DecisionTreeVisualizer"));
const NaiveBayesVisualizer = lazy(() => import("./components/ml/NaiveBayesVisualizer"));
const RandomForestVisualizer = lazy(() => import("./components/ml/RandomForestVisualizer"));
const GradientBoostingVisualizer = lazy(() => import("./components/ml/GradientBoostingVisualizer"));
const EvaluationMetricsVisualizer = lazy(() => import("./components/ml/EvaluationMetricsVisualizer"));
const PvsNpVisualizer = lazy(() => import("./components/ml/PvsNpVisualizer"));
const ArticlesIndex = lazy(() => import("./components/articles/ArticlesIndex"));
const ArticlePage = lazy(() => import("./components/articles/ArticlePage"));
const TokenizationVisualizer = lazy(() => import("./components/ml/TokenizationVisualizer"));
const DecodingVisualizer = lazy(() => import("./components/ml/DecodingVisualizer"));
const CachingVisualizer = lazy(() => import("./components/systemDesign/CachingVisualizer"));
const LoadBalancingVisualizer = lazy(() => import("./components/systemDesign/LoadBalancingVisualizer"));
const ConsistentHashingVisualizer = lazy(() => import("./components/systemDesign/ConsistentHashingVisualizer"));
const UpiVisualizer = lazy(() => import("./components/systemDesign/UpiVisualizer"));
const WhatsappVisualizer = lazy(() => import("./components/systemDesign/WhatsappVisualizer"));
const GoogleDocsVisualizer = lazy(() => import("./components/systemDesign/GoogleDocsVisualizer"));
const YoutubeVisualizer = lazy(() => import("./components/systemDesign/YoutubeVisualizer"));
const PlaygroundVisualizer = lazy(() => import("./components/systemDesign/PlaygroundVisualizer"));
const DesignProblemsVisualizer = lazy(() => import("./components/systemDesign/DesignProblemsVisualizer"));
const EmbeddingsVisualizer = lazy(() => import("./components/ml/EmbeddingsVisualizer"));
const KvCacheVisualizer = lazy(() => import("./components/ml/KvCacheVisualizer"));
const LoraVisualizer = lazy(() => import("./components/ml/LoraVisualizer"));
const QuantizationVisualizer = lazy(() => import("./components/ml/QuantizationVisualizer"));
const MixtureOfExpertsVisualizer = lazy(() => import("./components/ml/MixtureOfExpertsVisualizer"));
const TransformerVisualizer = lazy(() => import("./components/ml/TransformerVisualizer"));
const McpVisualizer = lazy(() => import("./components/ml/McpVisualizer"));
const GraphTraversalVisualizer = lazy(() => import("./components/GraphTraversalVisualizer"));
const HeapDataStructure = lazy(() => import("./components/Datastructures/Heaps/heapDataStructure"));
const DynamicProgrammingVisualizer = lazy(() => import("./components/DynamicProgrammingVisualizer"));
const TopologicalSortVisualizer = lazy(() => import("./components/TopologicalSortVisualizer"));
const NQueensVisualizer = lazy(() => import("./components/NQueensVisualizer"));
const TrieVisualizer = lazy(() => import("./components/trie/TrieVisualizer"));

/**
 * One entry per catalogue key.
 *
 * Typed as a Record over VisualizationKey so a catalogue entry with no route,
 * or a route whose path is misspelled, is a compile error. Before this the two
 * lists were kept in step by hand, and a mismatch rendered a blank page under
 * no header with nothing to catch it.
 *
 * "own" means the component renders its own full-screen chrome via
 * VisualizerLayout and needs `onBack`; "page" means it is plain content that
 * VisualizerPage wraps.
 */
type RouteSpec =
  | { kind: "own"; Component: React.ComponentType<{ onBack: () => void }>; nested?: true }
  | { kind: "page"; title: string; Component: React.ComponentType };

const VISUALIZER_ROUTES: Record<VisualizationKey, RouteSpec> = {
  binarySearch: { kind: "own", Component: BinarySearchVisualizer },
  sortingAlgorithms: { kind: "own", Component: SortingAlgorithmVisualizer },
  linkedList: { kind: "own", Component: LinkedListVisualizer },

  longestSubarray: { kind: "page", title: "Longest Subarray with Sum K", Component: LongestSubarraySumKVisualizer },
  spiralMatrix: { kind: "page", title: "Spiral Matrix Traversal", Component: SpiralMatrixAnimation },
  rotateImage: { kind: "page", title: "Rotate Image", Component: RotateImageVisualizer },
  binaryTree: { kind: "page", title: "Binary Tree Traversal", Component: BinaryTreeTraversalVisualizer },
  stack: { kind: "page", title: "Stacks & Queues", Component: StackAndQueueVisualizer },
  hareTortoise: { kind: "page", title: "Floyd's Cycle Detection", Component: FloydsAlgorithmVisualizer },
  tree: { kind: "page", title: "Binary Search Tree", Component: TreeVisualizer },
  neuralNetwork: { kind: "page", title: "Neural Network", Component: NeuralNetworkTrainer },
  gradientDescent: { kind: "page", title: "Gradient Descent", Component: GradientDescentVisualizer },
  linearRegression: { kind: "page", title: "Linear Regression", Component: LinearRegressionVisualizer },
  kMeans: { kind: "page", title: "K-Means Clustering", Component: KMeansVisualizer },
  attention: { kind: "page", title: "Self-Attention", Component: AttentionVisualizer },
  sampling: { kind: "page", title: "Next-Token Sampling", Component: SamplingVisualizer },
  decoding: { kind: "page", title: "Decoding: Greedy vs Beam Search", Component: DecodingVisualizer },
  caching: { kind: "page", title: "Caching", Component: CachingVisualizer },
  loadBalancing: { kind: "page", title: "Load Balancing", Component: LoadBalancingVisualizer },
  consistentHashing: { kind: "page", title: "Consistent Hashing", Component: ConsistentHashingVisualizer },
  upi: { kind: "page", title: "Design UPI: Two Banks, One Payment", Component: UpiVisualizer },
  whatsapp: { kind: "page", title: "Design WhatsApp: One Message, Every Device", Component: WhatsappVisualizer },
  googleDocs: { kind: "page", title: "Design Google Docs: Two People, One Document", Component: GoogleDocsVisualizer },
  youtube: { kind: "page", title: "Design YouTube: One Video, Upload to Play", Component: YoutubeVisualizer },
  playground: { kind: "page", title: "System Design Playground", Component: PlaygroundVisualizer },
  designProblems: { kind: "page", title: "Design Problems", Component: DesignProblemsVisualizer },
  rag: { kind: "page", title: "RAG: Retrieval-Augmented Generation", Component: RagVisualizer },
  aiAgents: { kind: "own", Component: AiAgentsCourse, nested: true },
  advancedRag: { kind: "own", Component: AdvancedRagCourse, nested: true },
  logisticRegression: { kind: "page", title: "Logistic Regression", Component: LogisticRegressionVisualizer },
  overfitting: { kind: "page", title: "Overfitting & Regularisation", Component: OverfittingVisualizer },
  knn: { kind: "page", title: "K-Nearest Neighbours", Component: KnnVisualizer },
  pca: { kind: "page", title: "Principal Component Analysis", Component: PcaVisualizer },
  svm: { kind: "page", title: "Support Vector Machine", Component: SvmVisualizer },
  clustering: { kind: "page", title: "DBSCAN & Hierarchical Clustering", Component: ClusteringVisualizer },
  cnn: { kind: "page", title: "Convolutional Neural Network", Component: CnnVisualizer },
  vectorSearch: { kind: "page", title: "Vector Search: HNSW, IVF, PQ and LSH", Component: VectorSearchVisualizer },
  decisionTree: { kind: "page", title: "Decision Tree", Component: DecisionTreeVisualizer },
  naiveBayes: { kind: "page", title: "Naive Bayes", Component: NaiveBayesVisualizer },
  randomForest: { kind: "page", title: "Random Forest", Component: RandomForestVisualizer },
  gradientBoosting: { kind: "page", title: "Gradient Boosting", Component: GradientBoostingVisualizer },
  evaluationMetrics: { kind: "page", title: "Evaluation Metrics", Component: EvaluationMetricsVisualizer },
  pVsNp: { kind: "page", title: "P vs NP", Component: PvsNpVisualizer },
  tokenization: { kind: "page", title: "Tokenization", Component: TokenizationVisualizer },
  embeddings: { kind: "page", title: "Embeddings", Component: EmbeddingsVisualizer },
  transformer: { kind: "page", title: "The Transformer", Component: TransformerVisualizer },
  kvCache: { kind: "page", title: "KV Cache", Component: KvCacheVisualizer },
  lora: { kind: "page", title: "Fine-Tuning & LoRA", Component: LoraVisualizer },
  quantization: { kind: "page", title: "Quantization", Component: QuantizationVisualizer },
  mixtureOfExperts: { kind: "page", title: "Mixture of Experts", Component: MixtureOfExpertsVisualizer },
  mcp: { kind: "page", title: "MCP: Model Context Protocol", Component: McpVisualizer },
  graph: { kind: "page", title: "Graph Algorithms", Component: GraphTraversalVisualizer },
  heap: { kind: "page", title: "Heap Data Structure", Component: HeapDataStructure },

  dynamicProgramming: { kind: "page", title: "Dynamic Programming", Component: DynamicProgrammingVisualizer },
  topologicalSort: { kind: "page", title: "Topological Sort & Union-Find", Component: TopologicalSortVisualizer },
  nQueens: { kind: "page", title: "N-Queens Backtracking", Component: NQueensVisualizer },
  trie: { kind: "page", title: "Trie (Prefix Tree)", Component: TrieVisualizer },
  arraysHashing: { kind: "page", title: "Arrays & Hashing", Component: ArraysHashingPage },
  twoPointers: { kind: "page", title: "Two Pointers", Component: TwoPointersPage },
  slidingWindow: { kind: "page", title: "Sliding Window", Component: SlidingWindowPage },
  stackPattern: { kind: "page", title: "Stack", Component: StackPage },
  binarySearchPattern: { kind: "page", title: "Binary Search", Component: BinarySearchPage },
  linkedListPattern: { kind: "page", title: "Linked List", Component: LinkedListPage },
  treesPattern: { kind: "page", title: "Trees", Component: TreesPage },
  triesPattern: { kind: "page", title: "Tries", Component: TriesPage },
  heapPattern: { kind: "page", title: "Heap / Priority Queue", Component: HeapPage },
  backtrackingPattern: { kind: "page", title: "Backtracking", Component: BacktrackingPage },
  graphsPattern: { kind: "page", title: "Graphs", Component: GraphsPage },
  advancedGraphsPattern: { kind: "page", title: "Advanced Graphs", Component: AdvancedGraphsPage },
  dp1Pattern: { kind: "page", title: "1-D Dynamic Programming", Component: Dp1Page },
  dp2Pattern: { kind: "page", title: "2-D Dynamic Programming", Component: Dp2Page },
  greedyPattern: { kind: "page", title: "Greedy", Component: GreedyPage },
  intervalsPattern: { kind: "page", title: "Intervals", Component: IntervalsPage },
  mathPattern: { kind: "page", title: "Math & Geometry", Component: MathPage },
  bitsPattern: { kind: "page", title: "Bit Manipulation", Component: BitsPage },
};

/** Deliberately plain: the UI checker samples ~1.4s after load, so a fallback
 *  that animates or delays would be what it measures. */
const ChunkFallback = () => (
  <p className="p-8 text-center text-sm text-muted-foreground">Loading visualizer…</p>
);

const VisualizeWrapper = () => {
  const navigate = useNavigate();
  // Back returns to wherever the user came from; see lib/navigation.
  const backFor = (key: VisualizationKey) => () => {
    if (canGoBack()) navigate(-1);
    else navigate(directoryFor(key, visualizations), { replace: true });
  };

  return (
    <Routes>
      {(Object.entries(VISUALIZER_ROUTES) as [VisualizationKey, RouteSpec][]).map(
        ([key, spec]) => (
          <Route
            key={key}
            path={spec.kind === "own" && spec.nested ? `${key}/*` : key}
            element={
              spec.kind === "own" ? (
                <Suspense fallback={<ChunkFallback />}>
                  <spec.Component onBack={backFor(key)} />
                  <div className="mx-auto w-full max-w-7xl px-3 pb-8 sm:px-6">
                    <RelatedTopics topicKey={key} />
                    <RelatedArticles topicKey={key} />
                    <TopicEnd topicKey={key} />
                  </div>
                </Suspense>
              ) : (
                // Suspense sits inside the page, not around it, so the header
                // and its Back button are in the DOM while the chunk loads.
                <VisualizerPage title={spec.title} description={allVisualizations.find((viz) => viz.key === key)?.description} onBack={backFor(key)} {...systemDesignChrome(key)}>
                  <Suspense fallback={<ChunkFallback />}>
                    <spec.Component />
                    <RelatedTopics topicKey={key} />
                    <RelatedArticles topicKey={key} />
                    <TopicEnd topicKey={key} />
                  </Suspense>
                </VisualizerPage>
              )
            }
          />
        ),
      )}

      <Route index element={<Navigate to="/visualizations" replace />} />
      {/* Without this, /visualize/typo rendered a blank page under no header. */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

function App() {
  // Wake the backend while the user is still reading; see warmBackend.
  // There is no splash screen any more: it held every page behind a fixed
  // 1.8s "System initializing" animation that was waiting on nothing.
  useEffect(() => warmBackend(), []);

  return (
    <>
      <div>
        <AuthProvider>
          <>
            <Seo />
            <ScrollToHash />
            <ProgressSync />
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/about" element={<About />} />
              <Route path="/visualizations" element={<VisualizationDirectory />} />
              <Route path={NEETCODE_PATH} element={<LearningPath />} />
              <Route path="/progress" element={<Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading your progress…</p>}><MyProgress /></Suspense>} />
              <Route path={OLD_NEETCODE_PATH} element={<Navigate to={NEETCODE_PATH} replace />} />
              <Route path="/articles" element={<Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading articles…</p>}><ArticlesIndex /></Suspense>} />
              <Route path="/articles/:slug" element={<Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading article…</p>}><ArticlePage /></Suspense>} />

              {/* Visualization Routes */}
              <Route path="/visualize/*" element={<VisualizeWrapper />} />

              {/* AI tutor */}
              <Route
                path="/chat"
                element={
                  <Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading AI tutor…</p>}>
                    <ChatInterface />
                  </Suspense>
                }
              />

              {/* Fallback route */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </>
        </AuthProvider>
      </div>
    </>
  );
}

export default App;
