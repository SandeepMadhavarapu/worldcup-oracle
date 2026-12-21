# WorldCup Oracle engineering guide

Simulation · TypeScript · [Project overview](README.md) · [Review the evidence](docs/model-notes.md)

## How do team ratings become tournament probabilities?

Separate sample results from provider data so a simulation remains inspectable without paid services.

```mermaid
flowchart LR
 A["Team ratings"] --> B["Score model"] --> C["Bracket simulation"]
```

WorldCup Oracle uses Elo-style ratings and a Poisson-style score matrix to simulate scores. Monte Carlo simulations carry results through the bracket. Simplifications include a penalty shootout coin flip.

## Evidence and scope

The baseline combines Elo-style updates with score simulations. Penalty shootouts and knockout pairing use approximations. This is a project snapshot. Use the repository’s Actions history for recent automated checks.

## Reproduce a check

Start in the repository root after completing the README setup. Install dependencies with npm install. Keep LIVE_DATA_PROVIDER set to none for sample data.

```sh
npm run test\nnpm run typecheck
```

Test bracket advancement, tie handling and the probability totals. Record simulation settings and label the data source.

## Reviewing a change

Include the original behavior, a minimal example, the expected result and the command output in the pull request. Flag environment-specific checks you could not run. Use only public or synthetic examples and remove credentials from logs.

[Contribution notes](CONTRIBUTING.md) · [Report a security issue](SECURITY.md)
