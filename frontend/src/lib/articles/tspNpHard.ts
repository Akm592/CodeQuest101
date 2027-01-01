import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.

export const tspNpHard: Article = {
  slug: "is-travelling-salesman-np-hard-or-np-complete",
  title: "Is the Travelling Salesman Problem NP-hard or NP-complete?",
  seoTitle: "Is TSP NP-Hard or NP-Complete? It Depends",
  description:
    "Finding the shortest route is NP-hard. Asking if a route fits a budget is NP-complete. See why the traveling salesman problem has two answers, with live demos.",
  published: "2027-01-01",
  readMinutes: 6,
  tags: ["Complexity", "Algorithms"],
  related: [
    { label: "P vs NP visualizer", to: "/visualize/pVsNp" },
    { label: "Binary search", to: "/visualize/binarySearch" },
    { label: "Dynamic programming", to: "/visualize/dynamicProgramming" },
  ],
  blocks: [
    {
      type: "md",
      text: `**Both, because there are two versions of the problem.**

- **"What is the shortest route?"** is **NP-hard**.
- **"Is there a route of 500 km or less?"** is **NP-complete**, and therefore NP-hard too.

People use one name for both, which is why you'll find pages that seem to disagree. Once you see what separates the two questions, you won't need to memorise the answer.

## Two questions about the same map

A salesman must visit every town once and come home. (In American English he's the *traveling* salesman, and the problem is often shortened to TSP.)

The first question asks for a **route**. Computer scientists call it the *optimisation* version. The second gives you a budget and asks for a **yes or no**. That's the *decision* version.

The budget looks like a small detail. It changes what you can check.

## Why only one of them is easy to check

A yes/no problem is in **NP** if every "yes" comes with evidence you can check quickly. And **NP-complete** means two things at once: the problem is in NP, and it's at least as hard as everything else in NP.

Suppose someone hands you a finished route. Here are two things they might claim about it:`,
    },
    { type: "embed", id: "tspTwoClaims" },
    {
      type: "md",
      text: `**Claim 1** is the budget question. Add up the roads, make sure every town is there, and you're done. The route itself is the evidence. That puts the yes/no version in NP.

**Claim 2** is the shortest-route question. The route doesn't help you much here, because it says nothing about the routes you *haven't* seen.

Could there be some other quick evidence that nothing shorter exists? Nobody has found any that always works. Checking that a route is the shortest is known to be **coNP-complete**, so a short proof for every map would mean NP = coNP, which most experts doubt.

There's a more formal reason too. NP is a class of *yes/no* problems. "Find the shortest route" doesn't have a yes or no answer, so it can't be in NP, and so it can't be NP-complete. NP-hard is the label that fits.

## Why it's hard at all

The usual proof borrows the hardness of another problem. In the **Hamiltonian cycle** problem, you get a map where only some towns are joined by roads, and must say whether a round trip through every town exists. That one is NP-complete.

Now turn it into a salesman problem with n towns:

1. If two towns are joined by a road, call the distance **1**.
2. If they aren't, call it **2**.
3. Ask: is there a round trip of length **n** or less?

A trip through n towns uses n legs, so its length is n only if every leg is a real road. A fast answer to the salesman's question would give you a fast answer to the other one.

Notice the direction. You turn the problem **already known to be hard** into yours. Going the other way proves nothing about how hard yours is, and it's an easy slip to make.

## Does the difference matter?

Less than you'd expect. If you had a fast way to answer the yes/no question, you could find the shortest length with a tool you already know: **binary search**.

Try it. You can only ask "is there a route of this length or less?"`,
    },
    { type: "embed", id: "tspBudgetSearch" },
    {
      type: "md",
      text: `Each answer cuts the range, and asking about the middle cuts it in half. (This works because the distances are whole numbers.)

You can recover the route as well. Keep the shortest length as your budget, pretend one road is hugely long, and ask again. If the answer is still yes, you don't need that road, so leave it out. Go through every road like this and the ones left form a shortest route.

So a fast method for *either* version would give you a fast method for both. Either one would also prove that P = NP.

## Hard doesn't mean hopeless

NP-hard is about the **worst case**. It says no method is known that is fast on *every* map. It doesn't say your map is impossible.

- **Better than trying everything.** With 20 towns there are about 6 × 10¹⁶ routes. The Held–Karp algorithm uses dynamic programming and takes roughly n² × 2ⁿ steps, around 420 million. That still explodes, just much later.
- **Huge maps have been solved.** In 2006, researchers proved the shortest tour through **85,900 points** on a computer chip. It took over 136 years of computer time, spread across many machines.

That second story shows the whole idea of this article. A shortcut method had already found that exact tour in **May 2004**. What took until 2006 was proving that **nothing shorter existed**.

## What to say in an interview

> "Finding the shortest tour is NP-hard. The decision version, whether a tour within a given budget exists, is NP-complete, because you can check a proposed tour in polynomial time."

Then avoid these:

- **"NP means not polynomial."** It stands for *nondeterministic polynomial time*. Every problem in P is in NP too.
- **"NP-hard means it's in NP."** Not always. NP-hard only means *at least as hard as* everything in NP.
- **"It's NP-complete, so we can't solve it."** You can solve small cases exactly, and use good approximations for big ones.

## In short

- **Shortest route:** NP-hard.
- **Route within a budget:** NP-complete.
- The gap is about checking: adding up a route is easy, but ruling out every other route isn't.
- Solve one quickly and you can solve the other quickly.

For the full map of P, NP, NP-complete and NP-hard, open the [P vs NP visualizer](/visualize/pVsNp). For a famous problem that probably *isn't* NP-complete, read [Is RSA built on an NP-hard problem?](/articles/is-rsa-built-on-an-np-hard-problem)

## Sources

- University of New Hampshire, [NP-completeness proof by reduction](https://www.cs.unh.edu/~sjw1000/reduction-proof.pdf): the same idea from Hamiltonian cycle, using distances 0 and 1
- Richard Karp, [Reducibility among combinatorial problems](https://link.springer.com/doi/10.1007/978-1-4684-2001-2_9) (1972): Hamiltonian circuit is NP-complete
- Marzio De Biasi, [Minimal TSP tour is coNP-complete](https://arxiv.org/abs/1403.3431) (2014), which credits the first proof to Papadimitriou and Steiglitz
- Wikipedia, [Held–Karp algorithm](https://en.wikipedia.org/wiki/Held%E2%80%93Karp_algorithm)
- University of Waterloo, [The 85,900-point tour](https://www.math.uwaterloo.ca/tsp/pla85900/index.html) and [how the best known tour improved](https://www.math.uwaterloo.ca/tsp/pla85900/heur/heur.htm)
- Applegate and others, [Certification of an optimal TSP tour through 85,900 cities](https://www.math.uwaterloo.ca/~bico/papers/proof.pdf) (2009): the computer time`,
    },
  ],
};
