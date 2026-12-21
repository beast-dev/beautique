The trait changes from state to state along the branches of the tree as a continuous-time Markov chain: in a short time $\mathrm{d}t$, a lineage in state $i$ changes to state $j$ with probability $q_{ij}\,\mathrm{d}t$. The rates $q_{ij}$ are relative rates multiplied by one overall rate of change, in changes per year, which is the clock of the trait.

The states of the ancestors are not parameters. They are summed over in the likelihood, and can be drawn afresh for each tree that is logged.

### Symmetric and asymmetric rates

With $K$ states there are $K(K-1)/2$ relative rates when a rate is the same in both directions, and $K(K-1)$ when each direction has its own. That is many parameters to estimate from one value per taxon. **BSSVS** (Bayesian stochastic search variable selection) gives each rate an indicator that switches it on or off, with a prior that favours few rates being on. How often a rate is on is the support for a connection between its two states.

### Rates predicted by a GLM

The rates are not estimated one by one, but predicted from what is known of the states: the distance between two places, the size of their populations. The log of each rate is a sum over the predictors,

$$
\ln q_{ij} = \sum_p \beta_p\,\delta_p\,x_{p,ij} + \epsilon_{ij}
$$

where $x_{p,ij}$ is the value of predictor $p$ for a change from $i$ to $j$, $\beta_p$ is its coefficient, $\delta_p$ is 1 or 0 as the predictor is in the model or not, and $\epsilon_{ij}$ is a random effect, if there are any. A coefficient says how strongly, and in which direction, its predictor is associated with the rate; how often a predictor is in the model is the support for it.
