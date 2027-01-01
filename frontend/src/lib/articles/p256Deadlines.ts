import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.

export const p256Deadlines: Article = {
  slug: "is-p256-broken-2027-encryption-deadlines",
  title: "Is P-256 broken? What the 2027 encryption deadlines mean for your website",
  seoTitle: "Is P-256 Broken? 2027 Deadlines for Your Website",
  description:
    "Major browsers plan to stop trusting P-256 certificate authorities on 15 March 2027. Check whether your website is affected, and see what comes next.",
  published: "2027-01-01",
  readMinutes: 8,
  tags: ["Cryptography", "Web security"],
  related: [{ label: "P vs NP visualizer", to: "/visualize/pVsNp" }],
  blocks: [
    {
      type: "md",
      text: `Two days before the new year, five US government agencies told companies to hurry up and replace some of the encryption that protects the internet. On the list was **P-256**, a small piece of maths that helps secure a huge number of websites.

So is it broken? **As of 1 January 2027, we found no published attack that works against it in practice.** But the US government wants it replaced quickly, and it hasn't said exactly why. The date that matters most for websites is close: **15 March 2027**.

The good news is that you can check your own site in about a minute.

## What P-256 does when you open a website

P-256 is an **elliptic curve**. Your browser and a website can use it for two separate jobs:

1. **Agreeing on a secret key**, so nobody in between can read the traffic.
2. **Proving who the website is.** A certificate authority signs the website's certificate, and the website shows that it holds the matching private key.

Most of the confusion in the news comes from mixing these two up. The browser deadline is only about the second job.

## Will your website break in March?

A website doesn't prove its identity alone. Its certificate is signed by an **intermediate** certificate authority (CA), which is signed by a **root** CA that your browser already trusts. That is the **certificate chain**.

From 15 March 2027, Chrome, Edge, Firefox and Apple's systems (Safari included) plan to reject a public chain if **a CA in it** uses a P-256 key. Your site's own P-256 key doesn't trigger the block.

Two dates come earlier:

- **15 January 2027:** Apple's rules stop CAs from using P-256 keys to sign new website certificates. This affects CAs, not certificates you already have.
- **23 February 2027:** Windows stops trusting P-256 *root* certificates, which can affect Windows apps before browsers change.

Try the browser rule:`,
    },
    { type: "embed", id: "certChainCheck" },
    {
      type: "md",
      text: `To check a real site, run this in a Linux or macOS terminal with your own domain:

\`\`\`
DOMAIN=example.com
openssl s_client -connect "$DOMAIN:443" -servername "$DOMAIN" -showcerts </dev/null 2>/dev/null |
  openssl crl2pkcs7 -nocrl -certfile /dev/stdin |
  openssl pkcs7 -print_certs -text -noout |
  grep -E "Subject:|Public-Key:|NIST CURVE:"
\`\`\`

The first \`Subject\` is normally your site, and the ones after it are CAs. If a **CA** shows \`NIST CURVE: P-256\`, the March deadline affects you. (You may also see P-256 called \`prime256v1\` or \`secp256r1\`. They are the same curve.)

This shows only what the server sends. Servers often leave the root out, and a browser may build a different chain, so confirm it in your browser's certificate viewer too.

If you find one, you don't need to fix any maths. Ask your CA or hosting company for a certificate from another chain. Many hosts renew certificates automatically, but check rather than assume.

## The longer timeline

NIST, the US standards body, published its new dates on 30 December 2026. It labels each algorithm with a status:

- **Acceptable:** fine to use.
- **Deprecated:** you may still use it, but there is some security risk and you have to judge it.
- **Legacy use:** only for data that is already protected, such as checking an old signature.
- **Disallowed:** not allowed for that use.

The slider shows whether you can still use each one to protect **new** data:`,
    },
    { type: "embed", id: "cryptoTimeline" },
    {
      type: "md",
      text: `Two things surprise people here.

**AES stays.** It scrambles the actual data once both sides share a key, and NIST shows no end date for it (apart from an old mode called ECB, which is already ruled out for encrypting new data). The trouble is with *public-key* algorithms, the ones used to agree on that key and to sign things.

**Newer doesn't mean longer-lasting.** Small curves such as Ed25519 go *before* RSA, although RSA is much older.

These are American standards. They apply directly to systems that must follow US federal cryptography rules. Everyone else, in India or anywhere, will feel them mostly through contracts, browsers, cloud providers and customers' security checklists.

## What replaces it

P-256 and RSA each rest on a problem long believed to be hard for ordinary computers, but that a large enough quantum computer could solve with Shor's algorithm. The replacements need a different kind of hard problem.

**ML-KEM**, the new way to agree on a key, uses **lattices**. The core idea is surprisingly simple: take easy equations and make every answer slightly wrong.

With no noise, this is school algebra. Turn the noise on and see what happens:`,
    },
    { type: "embed", id: "latticeToy" },
    {
      type: "md",
      text: `The attacker's small errors get multiplied until the answer is useless. The owner of the secret doesn't care, because a little noise can be rounded away.

With two unknowns you could still try every pair. With hundreds, nobody knows a practical way, on a normal computer or a quantum one.

That isn't a proof, just as it isn't for [RSA and factoring](/articles/is-rsa-built-on-an-np-hard-problem), and people keep testing it. In November 2026 Anthropic published a new quantum method for some problems of this type. On the real ML-KEM settings it would be far slower than attacks already known, and Cloudflare called the work "purely theoretical".

For signatures, the matching standards are **ML-DSA**, also built on lattices, and **SLH-DSA**, built on hash functions.

## You may already be using it

Current versions of Chrome, Edge, Firefox and Safari can agree on keys with **X25519MLKEM768**. It is a **hybrid**: it runs a classic curve *and* ML-KEM, and mixes the two results. Done properly, the traffic stays private as long as either one holds.

Cloudflare said in December 2026 that 73% of human connections to its network already use post-quantum encryption.

Keys went first for a good reason. Someone can **record your traffic today and decrypt it years later**. A signature is different: forging one later doesn't help them get into a connection that has already ended.

Certificates come next. Ordinary post-quantum signatures are large, so browsers and CAs are working on a more compact design called **Merkle Tree Certificates**. Let's Encrypt is aiming for early February 2027, but says the date isn't firm.

## What to do now

1. **Check your certificate chain** with the command above, and replace a P-256 root before 23 February, or a P-256 intermediate before 15 March.
2. **Update your certificate tool.** If it lets you choose, Let's Encrypt suggests 384-bit ECDSA or 3072-bit RSA.
3. **Turn on hybrid key exchange.** OpenSSL 3.5 and Go 1.24 offer X25519MLKEM768 by default, but your own settings can override that. After updating, check that connections really use it.
4. **List where you use public-key cryptography:** SSH keys, signed tokens (JWTs), app signing, VPNs and old devices.
5. **Remove the oldest pieces first.** The agencies want DSA, some old Diffie-Hellman groups and pairing-based cryptography dealt with immediately.
6. **Make algorithms easy to swap.** Put the choice in configuration, not all over your code.
7. **Don't write your own.** Use a well-tested library.

And don't panic-replace everything this weekend. A rushed change to login or signing code can do more damage than the problem you're trying to avoid.

## What we don't know

The agencies say AI labs made mathematical discoveries that put some public-key cryptography at risk. They **haven't published the details**, or said how much weaker P-256 is.

Outside experts are working from hints too. The security writer Bruce Schneier wrote that a reliable source told him P-256 was "broken", then explained that the details aren't known and that the attack isn't practical enough to defeat real-world security yet. In cryptography, "broken" can simply mean weaker than it should be.

So be careful with any article, or any product, that claims to know. NIST says it has assessed the research and remains confident in the new standards.

## In short

- We found no published attack that works against P-256 in practice, but it is being retired.
- On **15 March 2027**, the major browsers plan to stop trusting public **CAs** with P-256 keys. Windows drops P-256 roots on **23 February**. Your own site's key isn't what triggers it.
- NIST's dates: for new data, small curves end after 2027. RSA and P-384 are deprecated after 2028 and planned to end after 2032.
- The replacement for key exchange hides a secret behind slightly wrong equations, and your browser probably uses it already.

## Sources

- NIST, [Accelerating cryptographic algorithm transition timelines](https://csrc.nist.gov/News/2026/accelerating-cryptographic-algorithm-transition) and [the full timelines](https://csrc.nist.gov/projects/crypto-transitions/timelines) (30 December 2026)
- NIST, [Follow-up joint statement on post-quantum cryptography](https://www.nist.gov/news-events/news/2026/12/usg-follow-joint-statement-post-quantum-cryptography) (30 December 2026)
- Google, [Keeping HTTPS connections safe in Chrome](https://blog.google/security/keeping-https-connections-safe-in-chrome/) (December 2026)
- Mozilla, [Intent to distrust P-256 CA certificates in Firefox](https://groups.google.com/a/mozilla.org/g/dev-security-policy/c/Hz2eddjL68c) (December 2026)
- Microsoft, [Trusted Root Program announcements](https://github.com/TrustedRootProgram/Program-Requirements/blob/main/Announcements.md) and [Certificate changes coming to Edge](https://blogs.windows.com/msedgedev/2026/12/04/post-quantum-certificate-changes-coming-to-microsoft-edge/) (4 December 2026)
- Apple, [Root Program Policy 2.1](https://github.com/apple/apple-root-program/blob/cd39a393402bfaab4c14a982fffab7a03e223b62/policy.md), section 1.7.1 (10 December 2026)
- Let's Encrypt, [Cryptographic algorithm plans and recommendations](https://letsencrypt.org/2026/12/03/crypto-algorithms) (3 December 2026)
- Cloudflare, [Project Quantum Leap](https://blog.cloudflare.com/project-quantum-leap/) (3 December 2026): the 73% figure
- IETF, [RFC 10024](https://www.rfc-editor.org/info/rfc10024/) (August 2026): how X25519MLKEM768 works
- HackerNoon, [X25519MLKEM768 explained](https://hackernoon.com/x25519mlkem768-explained-how-the-web-is-preparing-for-quantum-attacks) (December 2026): browser defaults
- [Go 1.24 release notes](https://go.dev/doc/go1.24) and [OpenSSL 3.5 release notes](https://openssl-library.org/news/openssl-3.5-notes): library defaults
- Symbolic Software, [How to interpret the follow-up guidance](https://symbolic.software/blog/2026-12-31-usg-post-quantum-follow-up/) (31 December 2026): what hasn't been disclosed
- Bruce Schneier, [AI's cryptography breakthroughs](https://www.schneier.com/blog/archives/2026/12/ais-cryptography-breakthroughs-present-a-danger-and-an-opportunity.html) and [NSA urging transition](https://www.schneier.com/blog/archives/2026/12/nsa-urging-transition-to-post-quantum-cryptography.html) (December 2026)
- PQShield, [Did Anthropic break PQC?](https://pqshield.com/publications/did-anthropic-break-pqc-no-far-from-it-and-here-is-why/) (December 2026), and Cloudflare, [Post-quantum cryptography is still safe](https://blog.cloudflare.com/pq-is-still-safe/) (1 December 2026)
- NIST, [FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) (August 2024)`,
    },
  ],
};
