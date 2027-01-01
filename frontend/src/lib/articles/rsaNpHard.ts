import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.

export const rsaNpHard: Article = {
  slug: "is-rsa-built-on-an-np-hard-problem",
  title: "Is RSA built on an NP-hard problem? Not quite",
  seoTitle: "Is RSA NP-Hard or NP-Complete? No, and Here's Why",
  description:
    "RSA's security rests on factoring, which isn't known to be NP-hard. Build a toy RSA, watch factoring explode, and see what P = NP would and wouldn't change.",
  published: "2026-12-05",
  updated: "2027-01-01",
  readMinutes: 6,
  tags: ["Cryptography", "Complexity"],
  related: [{ label: "P vs NP visualizer", to: "/visualize/pVsNp" }],
  blocks: [
    {
      type: "md",
      text: `You'll often hear that RSA, long used to protect web traffic, is secure because **factoring is NP-hard**. It sounds right, and it isn't quite. The real story is more interesting, and it shows what P vs NP does and doesn't tell us about security.

This article builds a tiny RSA you can play with, measures why factoring is the barrier, then returns to the map from the [P vs NP page](/visualize/pVsNp).

## How RSA works in four steps

1. Pick two primes, **p** and **q**. Multiply them: **n = p × q**. Publish n.
2. Compute **φ = (p − 1)(q − 1)**. Choose a public exponent **e** that shares no factor with φ.
3. Work out the private exponent **d**, the number with e × d ≡ 1 (mod φ). You can only do this if you know φ, and that needs p and q.
4. Encrypt a number m as **mᵉ mod n**. Decrypt with **cᵈ mod n**.

Anyone can encrypt with the public pair (n, e). Decrypting needs d, and working out d from the public values needs φ, which needs the factors of n. Try it below.

Real RSA uses primes of about 1,024 bits each, padding, and a vetted library. This toy encrypts one letter at a time, which a real system must never do.`,
    },
    { type: "embed", id: "rsaToy" },
    {
      type: "md",
      text: `## Easy one way, hard the other

Multiplying two primes takes about (bits ÷ 2)² steps with the schoolbook method. Even for a 2048-bit n that's around a million steps, a blink. Going backwards, finding p and q from n, is **factoring**.

The simplest method, trial division, tries every possible divisor up to √n. Every two extra bits doubles the work. Drag the slider and compare.`,
    },
    { type: "embed", id: "factoringRace" },
    {
      type: "md",
      text: `Faster methods than trial division exist. The general number field sieve is the best known classical one, but its running time still grows faster than any polynomial in the number of bits. That is the whole security argument: nobody knows a fast classical way to factor, and decades of effort haven't found one. (Strictly, RSA relies on the slightly different "RSA problem" of undoing mᵉ mod n. Factoring n would solve it, but nobody has proved the two are equally hard.) "Nobody knows" isn't a proof, and that matters in a moment.

## So is factoring NP-hard?

Factoring fits the NP pattern: given a claimed factor, you check it with one division. But it is **not known to be NP-complete**, and there is strong reason to doubt it is. (Since factoring is in NP, being NP-hard and being NP-complete mean the same thing here.)

The yes/no version ("does n have a factor d with 1 < d < k?") is in NP *and* in coNP. A "yes" is checked with the factor. A "no" is checked with the complete prime factorisation. If factoring were NP-complete, that would force **NP = coNP**, which almost nobody believes.

So factoring sits in the dashed "in-between?" zone of the map. Open it on the last step and flip to **P ≠ NP**:`,
    },
    { type: "embed", id: "complexityMap" },
    {
      type: "md",
      text: `Quantum computers add a twist. **Shor's algorithm** (announced 1994) factors in polynomial time on a large enough quantum computer. That doesn't mean quantum computers solve NP-complete problems. Factoring just isn't one of them, as far as anyone knows.

## What would P = NP mean for RSA?

- **If P = NP**, there would be a polynomial-time algorithm for every problem in NP, factoring included. In theory RSA, and essentially all public-key cryptography, would fall. (How practical that is would depend on how large the polynomial is.)
- **If P ≠ NP**, RSA is still not guaranteed safe. Factoring could be easy even then, because it isn't known to be NP-complete.

There is a second gap. NP-hardness is a *worst-case* idea: some inputs are hard. Cryptography needs problems that are hard on *typical* inputs, since a randomly chosen key must be hard to break, not just the worst possible one.

If a **one-way function** exists (easy to compute, hard to undo on average), then P ≠ NP. But nobody knows how to go the other way: P ≠ NP alone is not known to give secure cryptography.

## What comes next

Because of Shor's algorithm, standards bodies are moving to cryptography built on other problems. In August 2024 NIST finalised its first three post-quantum standards: **FIPS 203** (ML-KEM, key exchange, derived from CRYSTALS-Kyber), **FIPS 204** (ML-DSA, signatures) and **FIPS 205** (SLH-DSA, hash-based signatures). ML-KEM is built on lattices, not on factoring.

**Update, January 2027:** on 30 December 2026 NIST published faster dates. RSA (2048 bits and up) becomes deprecated after 2028 and is planned to be disallowed for new signatures and keys after 2032. Small elliptic curves such as P-256 go even sooner. See [what the 2027 encryption deadlines mean for your website](/articles/is-p256-broken-2027-encryption-deadlines).

## In short

- RSA's security rests on factoring being hard, **not on a proven NP-hard problem**.
- Factoring is in NP and coNP, not known to be NP-complete, and unlikely to be.
- P = NP would break RSA in principle. P ≠ NP wouldn't, by itself, make it safe.
- Quantum computers threaten RSA through Shor's algorithm, not through NP.

## Sources

- Rivest, Shamir and Adleman, [A Method for Obtaining Digital Signatures and Public-Key Cryptosystems](https://people.csail.mit.edu/rivest/Rsapaper.pdf) (1978)
- Wikipedia, [Integer factorization](https://en.wikipedia.org/wiki/Integer_factorization) and [Co-NP](https://en.wikipedia.org/wiki/Co-NP): factoring in NP ∩ coNP, and what NP-completeness would imply
- Wikipedia, [One-way function](https://en.wikipedia.org/wiki/One-way_function): one-way functions imply P ≠ NP, and the converse is open
- Peter Shor, [Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer](https://arxiv.org/abs/quant-ph/9508027)
- NIST, [First 3 finalized post-quantum encryption standards](https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards) (August 2024)
- NIST, [Cryptographic algorithm transition timelines](https://csrc.nist.gov/projects/crypto-transitions/timelines) (30 December 2026)`,
    },
  ],
};
