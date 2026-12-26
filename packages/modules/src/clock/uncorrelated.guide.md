Each branch has a rate of its own. The rates are drawn independently from one distribution, whose mean and spread are estimated. The rate of a branch says nothing about the rate of its parent, which is what *uncorrelated* means.

With the lognormal distribution, the rate $r_b$ of branch $b$ has

$$
\ln r_b \sim \mathcal{N}\!\left(\ln m - \tfrac{1}{2}\sigma^2,\ \sigma^2\right)
$$

where $m$ is the mean rate (`ucld.mean`) and $\sigma$ the standard deviation of the log rates (`ucld.stdev`). A $\sigma$ near 0 means that the rates hardly differ and the clock is nearly strict; a $\sigma$ of 1 or more is strong variation. The gamma distribution has a shape in place of $\sigma$. The exponential has neither: its spread is set by its mean.

Three summaries of the rates over the tree are logged:

- `meanRate`, the mean rate over the tree, each branch counting for its length;
- `coefficientOfVariation`, their standard deviation divided by their mean, which is the measure of how far the data are from a strict clock;
- `covariance`, of the rates of parent and child branches, which says whether fast branches tend to follow fast ones.

The rate of each branch is written to the trees file.
