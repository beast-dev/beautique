The values of the trait change along each branch of the tree as a random walk (Brownian diffusion). Over a branch $b$ that lasts a time $t_b$, the values at its end are normally distributed about the values at its start,

$$
\mathbf{x}_b \sim \mathcal{N}\!\left(\mathbf{x}_{\text{parent}(b)},\ t_b\,r_b\,\boldsymbol{\Sigma}\right)
$$

where $\boldsymbol{\Sigma}$ is the variance of the walk in a year, with the covariances between the values, and $r_b$ is the relative rate of diffusion of the branch. Both are estimated. The values at the ancestors are not parameters: they are integrated out, and can be drawn for each tree that is logged.

With the same rate on every branch ($r_b = 1$), this is homogeneous Brownian diffusion. A **relaxed random walk** gives each branch a rate of its own, drawn from a distribution, so that some lineages can move far faster than others: a long-distance move does not then have to be explained by a high rate everywhere. The Cauchy model has no parameter for the spread of the rates; the gamma and lognormal models have one, which is estimated.

For a spatial model the two values are the coordinates of a place, and the trees that are logged hold the place of each ancestor. With a latitude and a longitude, the rate of diffusion is also reported as a great-circle distance, in kilometres per year.
