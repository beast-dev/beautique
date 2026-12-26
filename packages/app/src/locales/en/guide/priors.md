Every parameter that is estimated has a prior: a probability distribution that says what values are plausible before the data are seen. The result of the analysis, the posterior, combines the priors with what the data say through the likelihood.

Each model gives its parameters default priors. They are worth reading all the same: a prior matters most where the data say little, and a default cannot know the scale of a particular problem.

Selecting a parameter shows its prior, the options of the prior and a picture of its density. The initial value is where the chain starts; it has to be a value that the prior and the bounds of the parameter allow.

Some priors are not simple densities. The **CTMC rate reference prior**, the default for clock rates, depends on the tree (doi:10.1002/cjs.5550360302), and a **Dirichlet** prior is on a set of values together, such as the base frequencies.
