BEAST estimates the posterior by Markov chain Monte Carlo (MCMC). At each step of the chain an *operator* proposes a change to the current state: a new value for a parameter, a rearrangement of the tree. The change is accepted or rejected according to how it alters the posterior probability.

- The **weight** of an operator sets how often it is chosen, relative to the others. Parameters that are hard to estimate, and the tree above all, need more of the chain's moves.
- The **size** of an operator's moves (its window, its scale factor) decides how often they are accepted. Small moves are accepted often and get nowhere; large ones are rarely accepted. With **adaptation**, BEAST adjusts the size as the chain runs so as to reach a target rate of acceptance.

The defaults are right for most analyses, and changing them does not change what is being estimated: only how efficiently. A parameter with all of its operators turned off stays at its initial value.

**Hamiltonian Monte Carlo** (HMC) operators use the gradient of the posterior to move many values at once. They are used by the models that provide them when they are asked for in [MCMC](step:mcmc).
