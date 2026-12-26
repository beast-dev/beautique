The rate of a branch is inherited from its parent, with a change. On the log scale,

$$
\ln r_b = \ln r_{\text{parent}(b)} + \phi_b
$$

and it is the increments $\phi_b$ that are estimated. Their prior, a Bayesian bridge, is sharply peaked at zero and has heavy tails. It shrinks most increments to nearly nothing, so that most branches have the rate of their parent, and still lets a few be large where the data call for a change. The local clocks are found by the analysis; they are not specified beforehand.

The `globalScale` parameter is the overall size of the increments.

The increments are many and strongly correlated, so they are sampled with Hamiltonian Monte Carlo whichever operators are chosen in [MCMC](step:mcmc). The rate of each branch is written to the trees file.
